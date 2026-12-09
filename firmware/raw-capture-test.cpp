#include "ESPowerIRController/raw_capture.h"
struct Sink {
  uint16_t values[12] = {};
  size_t used = 0;
  constexpr bool operator()(uint16_t value) {
    if (used == 12) return false;
    values[used++] = value;
    return true;
  }
};
constexpr bool testCapture() {
  // Large leading gap must be ignored; long FINAL space must be expanded.
  const uint16_t ticks[] = {65535, 4500, 2250, 65535};
  Sink sink;
  return espower::rawLength(ticks, 4, 2, 12) == 5 &&
    espower::emitRaw(ticks, 4, 2, 12, sink) && sink.used == 5 &&
    sink.values[0] == 9000 && sink.values[1] == 4500 &&
    sink.values[2] == 65535 && sink.values[3] == 0 && sink.values[4] == 65535;
}
constexpr bool testBounds() {
  const uint16_t ticks[] = {1, 65535};
  Sink sink;
  return !espower::emitRaw(ticks, 2, 3, 4, sink) && sink.used == 0 &&
    espower::rawLength(ticks, 2, 3, 5) == 5 &&
    espower::emitRaw(ticks, 2, 3, 5, sink) && sink.used == 5 &&
    sink.values[0] == 65535 && sink.values[1] == 0 && sink.values[2] == 65535 &&
    sink.values[3] == 0 && sink.values[4] == 65535;
}
constexpr bool testEdges() {
  const uint16_t ticks[] = {0, 0, 1, 65535};
  Sink sink;
  return espower::rawLength(ticks, 4, 1, 3) == 3 &&
    espower::emitRaw(ticks, 4, 1, 3, sink) && sink.values[0] == 0 &&
    sink.values[1] == 1 && sink.values[2] == 65535 &&
    espower::rawLength(ticks, 1, 1, 3) == 0 &&
    espower::rawLength(ticks, 4, 0, 3) == 0;
}
static_assert(testCapture(), "RAW index/count mismatch");
static_assert(testBounds(), "RAW writes beyond the accepted capacity");
static_assert(testEdges(), "RAW boundary handling");
