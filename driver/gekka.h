#pragma once
#include <stdint.h>
// All fields are integers for a stable C ABI across the two desktop hosts.
enum { GK_READ, GK_FILTER, GK_GAIN, GK_VOLUME, GK_BALANCE, GK_RATE, GK_AMP, GK_DRE, GK_COUNT, GK_POLL=GK_COUNT };
#ifdef _WIN32
__declspec(dllexport)
#endif
int gk_run(int model, int key, int value, int *state);
