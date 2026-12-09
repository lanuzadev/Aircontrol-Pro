#pragma once

// Rellena estos datos antes de cargar el firmware. Usa una cuenta Firebase
// exclusiva para este ESP32, con claims ownerUid y deviceId aprovisionados.
static constexpr char WIFI_SSID[] = "";
static constexpr char WIFI_PASSWORD[] = "";
static constexpr char DEVICE_EMAIL[] = "";
static constexpr char DEVICE_PASSWORD[] = "";
static constexpr char OWNER_UID[] = "";
static constexpr char DEVICE_ID[] = "";

// ESP32-C3 Mini OLED. GPIO0: SCT-013-000, GPIO1: ZMPT101B.
static constexpr int CURRENT_PIN = 0;
static constexpr int VOLTAGE_PIN = 1;
// OLED integrada de 72x40: I2C en GPIO5 (SDA) y GPIO6 (SCL).
static constexpr int OLED_SDA_PIN = 5;
static constexpr int OLED_SCL_PIN = 6;
static constexpr int OLED_I2C_ADDRESS = 0x3C; // Cambiar a 0x3D si tu pantalla lo requiere.

// SCT-013-000 100 A:50 mA con resistencia externa de 18 ohmios.
// Si usas otro burden, cambia este valor y calibra con un amperímetro.
static constexpr float CT_BURDEN_OHMS = 18.0f;
static constexpr float CT_RATIO = 2000.0f;
static constexpr float MIN_CURRENT_A = 0.08f;
static constexpr float ON_THRESHOLD_W = 30.0f;

static constexpr char API_KEY[] = "";
static constexpr char DATABASE_URL[] = "";
