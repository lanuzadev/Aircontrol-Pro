// ESPower: medidor ESP32 para un aire en red 220–240 V.
// SCT-013-000 100 A:50 mA + burden de 18 ohmios; ZMPT101B a 3,3 V.
// El IR y sus horarios los atiende el ESP8266 independiente.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <Wire.h>
#include <U8g2lib.h>
#include <time.h>
#include <math.h>
#include "config.h"
#include "root_ca.h"



static constexpr uint32_t MEASURE_INTERVAL_MS = 2000;
static constexpr uint32_t PUBLISH_INTERVAL_MS = 15000;
static constexpr uint32_t CHECKPOINT_INTERVAL_MS = 60000;
static constexpr uint32_t MAX_INTEGRATION_GAP_MS = 120000;
static constexpr size_t SAMPLE_COUNT = 800;
static constexpr uint32_t SAMPLE_PERIOD_US = 500;

Preferences prefs;
U8G2_SSD1306_72X40_ER_F_HW_I2C display(U8G2_R0, U8X8_PIN_NONE, OLED_SCL_PIN, OLED_SDA_PIN);
bool displayReady = false;
String idToken, refreshToken, savedDay;
uint32_t tokenStarted = 0, tokenLifetime = 0, authAttemptAt = 0;
uint32_t lastMeasureAt = 0, lastPublishAt = 0, lastCheckpointAt = 0;
double totalKwh = 0, dayKwh = 0, dayOnSeconds = 0;
float voltageScale = 0; // Se obtiene con CALV y un multímetro de referencia.
float currentScale = CT_RATIO / CT_BURDEN_OHMS; // A por voltio RMS de ADC.
float lastAdcVrms = 0, lastAdcIrms = 0;
float lastPowerW = 0, voltageV = 0, currentA = 0, powerW = 0;
bool measurementValid = false, calibrated = false;

String encode(const String &input) {
  String output;
  const char *hex = "0123456789ABCDEF";
  for (size_t i = 0; i < input.length(); i++) {
    unsigned char c = input[i];
    if (isalnum(c) || c == '-' || c == '_' || c == '.' || c == '~') output += char(c);
    else { output += '%'; output += hex[c >> 4]; output += hex[c & 15]; }
  }
  return output;
}

bool configured() {
  return String(WIFI_SSID) != "CAMBIAR_SSID" &&
         String(WIFI_PASSWORD) != "CAMBIAR_CLAVE_WIFI" &&
         String(DEVICE_EMAIL) != "CAMBIAR_CORREO_DISPOSITIVO" &&
         String(DEVICE_PASSWORD) != "CAMBIAR_CLAVE_DISPOSITIVO" &&
         String(OWNER_UID) != "CAMBIAR_UID_PROPIETARIO" &&
         String(DEVICE_ID) != "CAMBIAR_ID_AIRE";
}

int request(const String &url, const char *method, const String &body,
            const char *contentType, String &response) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  WiFiClientSecure tls;
  tls.setCACert(FIREBASE_ROOT_CA);
  tls.setHandshakeTimeout(15);
  HTTPClient http;
  http.setConnectTimeout(10000);
  http.setTimeout(15000);
  if (!http.begin(tls, url)) return -2;
  http.addHeader("Content-Type", contentType);
  int status = http.sendRequest(method, body);
  if (status >= 200 && status < 300) response = http.getString();
  else if (status < 0) {
    char error[160] = {0};
    int tlsCode = tls.lastError(error, sizeof(error));
    Serial.printf("HTTPS error %d, TLS %d: %s\n", status, tlsCode, error);
  }
  http.end();
  return status;
}

bool authenticate() {
  if (authAttemptAt && uint32_t(millis() - authAttemptAt) < 10000) return false;
  authAttemptAt = millis();
  bool refreshing = refreshToken.length() > 0;
  String body, response, url;
  const char *contentType;
  if (refreshing) {
    url = String("https://securetoken.googleapis.com/v1/token?key=") + API_KEY;
    body = "grant_type=refresh_token&refresh_token=" + encode(refreshToken);
    contentType = "application/x-www-form-urlencoded";
  } else {
    url = String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + API_KEY;
    JsonDocument data;
    data["email"] = DEVICE_EMAIL;
    data["password"] = DEVICE_PASSWORD;
    data["returnSecureToken"] = true;
    serializeJson(data, body);
    contentType = "application/json";
  }
  int status = request(url, "POST", body, contentType, response);
  body = "";
  JsonDocument result;
  if (status != 200 || deserializeJson(result, response)) {
    Serial.printf("Autenticación: HTTP %d\n", status);
    idToken = "";
    if (status == 400 || status == 401) refreshToken = "";
    return false;
  }
  idToken = result[refreshing ? "id_token" : "idToken"].as<String>();
  refreshToken = result[refreshing ? "refresh_token" : "refreshToken"].as<String>();
  uint32_t seconds = result[refreshing ? "expires_in" : "expiresIn"].as<String>().toInt();
  tokenLifetime = (seconds > 120 ? seconds - 120 : 60) * 1000UL;
  tokenStarted = millis();
  return idToken.length() > 0;
}

bool put(const String &path, JsonDocument &payload) {
  String body, response;
  serializeJson(payload, body);
  String url = String(DATABASE_URL) + path + ".json?auth=" + encode(idToken) + "&print=silent";
  int status = request(url, "PUT", body, "application/json", response);
  if (status == 204 || status == 200) return true;
  Serial.printf("Firebase PUT: HTTP %d\n", status);
  if (status == 401 || status == 403) idToken = "";
  return false;
}

struct RawReading {
  float adcVrms = 0;
  float adcIrms = 0;
  float adcReal = 0;
  bool valid = false;
};

RawReading sampleAc() {
  double sumV = 0, sumI = 0, sumV2 = 0, sumI2 = 0, sumVI = 0;
  float minV = 10, minI = 10, maxV = 0, maxI = 0;
  uint32_t next = micros();
  for (size_t n = 0; n < SAMPLE_COUNT; n++) {
    while (int32_t(micros() - next) < 0) { }
    next += SAMPLE_PERIOD_US;
    // Lecturas consecutivas: el desfase del módulo debe calibrarse físicamente.
    float v = analogReadMilliVolts(VOLTAGE_PIN) * 0.001f;
    float i = analogReadMilliVolts(CURRENT_PIN) * 0.001f;
    sumV += v; sumI += i; sumV2 += double(v) * v;
    sumI2 += double(i) * i; sumVI += double(v) * i;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    if (i < minI) minI = i;
    if (i > maxI) maxI = i;
    if ((n & 63) == 0) yield();
  }
  double meanV = sumV / SAMPLE_COUNT, meanI = sumI / SAMPLE_COUNT;
  RawReading result;
  result.adcVrms = sqrt(fmax(0.0, sumV2 / SAMPLE_COUNT - meanV * meanV));
  result.adcIrms = sqrt(fmax(0.0, sumI2 / SAMPLE_COUNT - meanI * meanI));
  result.adcReal = sumVI / SAMPLE_COUNT - meanV * meanI;
  // Recorte cerca de los raíles: esa muestra no debe convertirse en kWh.
  // En el ESP32-C3, 11 dB tiene un rango útil de aproximadamente 0–2,5 V.
  result.valid = minV > 0.05f && maxV < 2.45f && minI > 0.05f && maxI < 2.45f;
  return result;
}

bool localDate(String &date) {
  struct tm local;
  if (!getLocalTime(&local, 0)) return false;
  char buffer[11];
  strftime(buffer, sizeof(buffer), "%Y-%m-%d", &local);
  date = buffer;
  return true;
}

void checkpoint() {
  prefs.putDouble("total", totalKwh);
  prefs.putDouble("daily", dayKwh);
  prefs.putDouble("onSeconds", dayOnSeconds);
  prefs.putString("day", savedDay);
  lastCheckpointAt = millis();
}

void measure() {
  RawReading raw = sampleAc();
  uint32_t nowMs = millis();
  lastAdcVrms = raw.adcVrms;
  lastAdcIrms = raw.adcIrms;
  calibrated = voltageScale > 0 && currentScale > 0;
  String date;
  bool clockReady = localDate(date);
  measurementValid = raw.valid && calibrated && clockReady;
  if (measurementValid) {
    voltageV = raw.adcVrms * voltageScale;
    currentA = raw.adcIrms * currentScale;
    if (currentA < MIN_CURRENT_A) currentA = 0;
    float apparent = voltageV * currentA;
    powerW = currentA == 0 ? 0 : fminf(fabsf(raw.adcReal * voltageScale * currentScale), apparent);
    if (powerW < 5) powerW = 0;
    measurementValid = voltageV >= 180 && voltageV <= 260 &&
                       currentA <= 100 && isfinite(powerW);
  }
  if (measurementValid) {
    if (savedDay != date) {
      savedDay = date; dayKwh = 0; dayOnSeconds = 0;
      checkpoint();
    }
    uint32_t elapsed = uint32_t(nowMs - lastMeasureAt);
    if (lastMeasureAt && elapsed <= MAX_INTEGRATION_GAP_MS) {
      double seconds = elapsed / 1000.0;
      double increment = (lastPowerW + powerW) * 0.5 * seconds / 3600000.0 / 1000.0;
      totalKwh += increment; dayKwh += increment;
      if (powerW >= ON_THRESHOLD_W) dayOnSeconds = fmin(86400.0, dayOnSeconds + seconds);
    }
    lastPowerW = powerW;
  } else {
    lastPowerW = 0;
    voltageV = currentA = powerW = 0;
  }
  lastMeasureAt = nowMs;
  if (uint32_t(nowMs - lastCheckpointAt) >= CHECKPOINT_INTERVAL_MS) checkpoint();
}

void showDisplay() {
  if (!displayReady) return;
  char line[20];
  display.clearBuffer();
  display.setFont(u8g2_font_5x7_tf);
  snprintf(line, sizeof(line), "ESP %s", WiFi.status() == WL_CONNECTED ? "WiFi" : "OFF");
  display.drawStr(0, 7, line);
  if (!calibrated) {
    display.drawStr(0, 17, "Calibrar: CALV");
    display.drawStr(0, 27, "Envia CALV 230");
    display.drawStr(0, 38, "Monitor serie");
  } else if (!measurementValid) {
    display.drawStr(0, 17, "Sin medicion");
    display.drawStr(0, 27, "Revise sensor");
    display.drawStr(0, 38, "y hora NTP");
  } else {
    snprintf(line, sizeof(line), "%.0fV %.1fA", voltageV, currentA);
    display.drawStr(0, 17, line);
    display.setFont(u8g2_font_6x12_tf);
    snprintf(line, sizeof(line), "%.0fW", powerW);
    display.drawStr(0, 30, line);
    display.setFont(u8g2_font_5x7_tf);
    snprintf(line, sizeof(line), "Hoy %.3fkWh", dayKwh);
    display.drawStr(0, 39, line);
  }
  display.sendBuffer();
}

void serialCommands() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  float reference = 0;
  if (line.startsWith("CALV ")) {
    reference = line.substring(5).toFloat();
    if (reference >= 180 && reference <= 260 && lastAdcVrms > 0.05f) {
      voltageScale = reference / lastAdcVrms;
      prefs.putFloat("vscale", voltageScale);
      Serial.printf("Escala ZMPT: %.5f V/V ADC\n", voltageScale);
    } else Serial.println("CALV: usa el voltaje AC medido por multimetro (180-260 V).");
  } else if (line.startsWith("CALI ")) {
    reference = line.substring(5).toFloat();
    if (reference > 0.1f && reference <= 100 && lastAdcIrms > 0.003f) {
      currentScale = reference / lastAdcIrms;
      prefs.putFloat("iscale", currentScale);
      Serial.printf("Escala SCT: %.5f A/V ADC\n", currentScale);
    } else Serial.println("CALI: usa la corriente AC medida por pinza de referencia.");
  } else if (line == "STATUS") {
    Serial.printf("ADC RMS: V %.4f V, I %.4f V | escalas %.3f y %.3f | WiFi %s\n",
                  lastAdcVrms, lastAdcIrms, voltageScale, currentScale,
                  WiFi.status() == WL_CONNECTED ? "OK" : "OFF");
  }
}

void publish() {
  if (!measurementValid || WiFi.status() != WL_CONNECTED) return;
  if (idToken.isEmpty() || uint32_t(millis() - tokenStarted) >= tokenLifetime) {
    if (!authenticate()) return;
  }
  String base = String("/users/") + OWNER_UID;
  JsonDocument telemetry;
  telemetry["powerW"] = powerW;
  telemetry["voltageV"] = voltageV;
  telemetry["currentA"] = currentA;
  telemetry["energyKwh"] = totalKwh;
  telemetry["receivedAt"][".sv"] = "timestamp";
  bool telemetryOk = put(base + "/telemetry/" + DEVICE_ID, telemetry);
  JsonDocument daily;
  daily["deviceId"] = DEVICE_ID;
  daily["date"] = savedDay;
  daily["energyKwh"] = dayKwh;
  daily["onSeconds"] = dayOnSeconds;
  bool dailyOk = put(base + "/daily/" + DEVICE_ID + "_" + savedDay, daily);
  Serial.printf("%.0f W | %.1f V | %.2f A | hoy %.4f kWh | Firebase %s/%s\n",
                powerW, voltageV, currentA, dayKwh,
                telemetryOk ? "OK" : "ERROR", dailyOk ? "OK" : "ERROR");
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(100);
  prefs.begin("esp-meter", false);
  String identity = String(OWNER_UID) + "/" + DEVICE_ID;
  if (prefs.getString("identity", "") != identity) {
    prefs.clear();
    prefs.putString("identity", identity);
  }
  totalKwh = prefs.getDouble("total", 0);
  dayKwh = prefs.getDouble("daily", 0);
  dayOnSeconds = prefs.getDouble("onSeconds", 0);
  savedDay = prefs.getString("day", "");
  voltageScale = prefs.getFloat("vscale", 0);
  currentScale = prefs.getFloat("iscale", CT_RATIO / CT_BURDEN_OHMS);
  Wire.begin(OLED_SDA_PIN, OLED_SCL_PIN);
  display.setI2CAddress(OLED_I2C_ADDRESS << 1);
  displayReady = display.begin();
  analogReadResolution(12);
  analogSetPinAttenuation(CURRENT_PIN, ADC_11db);
  analogSetPinAttenuation(VOLTAGE_PIN, ADC_11db);
  if (!configured()) Serial.println("Completa config.h antes de usar Firebase.");
  else {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    configTzTime("CST6", "pool.ntp.org", "time.google.com");
  }
  Serial.println("Medidor ESPower. Usa STATUS, CALV <voltios>, CALI <amperios>.");
  showDisplay();
}

void loop() {
  serialCommands();
  uint32_t nowMs = millis();
  if (uint32_t(nowMs - lastMeasureAt) >= MEASURE_INTERVAL_MS) {
    measure();
    showDisplay();
  }
  if (configured() && uint32_t(millis() - lastPublishAt) >= PUBLISH_INTERVAL_MS) {
    lastPublishAt = millis();
    publish();
  }
  delay(10);
}
