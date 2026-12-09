#pragma once
#include <stddef.h>
#include <stdint.h>

namespace espower {
// The leading idle gap is not transmitted. Count and emit the SAME entries.
// A long duration is split as 65535,0,...,remainder to preserve mark/space phase.
template <typename Tick>
constexpr size_t rawLength(const Tick *ticks, size_t count, uint16_t tickUs, size_t limit) {
  if (!ticks || count < 2 || !tickUs) return 0;
  size_t length = 0;
  for (size_t i = 1; i < count; ++i) {
    const uint32_t us = uint32_t(ticks[i]) * tickUs;
    const size_t entries = 1 + (us ? (us - 1) / UINT16_MAX : 0) * 2;
    if (entries > limit - length) return 0;
    length += entries;
  }
  return length;
}

template <typename Tick, typename Sink>
constexpr bool emitRaw(const Tick *ticks, size_t count, uint16_t tickUs, size_t limit, Sink &sink) {
  const size_t length = rawLength(ticks, count, tickUs, limit);
  if (!length) return false;
  size_t written = 0;
  for (size_t i = 1; i < count; ++i) {
    uint32_t us = uint32_t(ticks[i]) * tickUs;
    while (us > UINT16_MAX) {
      if (written + 2 > length || !sink(uint16_t(UINT16_MAX)) || !sink(uint16_t(0))) return false;
      written += 2;
      us -= UINT16_MAX;
    }
    if (written >= length || !sink(uint16_t(us))) return false;
    ++written;
  }
  return written == length;
}
}
