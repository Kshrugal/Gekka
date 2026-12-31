#pragma once
#include <CoreAudio/CoreAudio.h>
typedef struct EQState EQState;
EQState *eq_create(void);
void eq_free(EQState *);
int eq_configure(EQState *, double rate, double trim, int count, const double *params);
int eq_render(EQState *,const AudioBufferList *input,AudioBufferList *output);
