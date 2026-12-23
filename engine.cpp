#include <cstdint>
#include <cstddef>

// Pre-interned values have collision-free IDs within a batch.
// 0 = unchanged, 1 = local, 2 = incoming, 3 = converged, 4 = conflict.
extern "C" void classify(std::size_t n, const uint32_t *base,
    const uint32_t *local, const uint32_t *head, uint8_t *out) noexcept {
    for (std::size_t i=0; i<n; ++i) {
        const bool l = local[i] != base[i], h = head[i] != base[i];
        out[i] = l && h ? 3 + (local[i] != head[i]) : l + 2*h;
    }
}
