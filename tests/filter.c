#include "../mac/Filter.h"
#include <math.h>
#include <assert.h>
#include <stdio.h>
int main(void){
    float x[512],y[512],l[256],r[256];
    AudioBufferList in={1,{{2,sizeof x,x}}},out={1,{{2,sizeof y,y}}};
    struct {UInt32 n;AudioBuffer buf[2];} planar={2,{{1,sizeof l,l},{1,sizeof r,r}}};
    EQState *s=eq_create();
    double params[]={0,1000,-6,1};
    assert(!eq_configure(s,48000,1,1,params));
    assert(eq_configure(s,48000,-3,1,params));
    for(int k=0;k<100;k++){
        for(int i=0;i<256;i++){x[2*i]=.2*sin(2*M_PI*1000*(k*256+i)/48000);x[2*i+1]=0;}
        assert(eq_render(s,&in,&out));
    }
    for(int i=0;i<256;i++){
        assert(y[2*i+1]==0);
        assert(fabs(y[2*i]-x[2*i]*pow(10,-9./20))<.0001);
    }
    assert(eq_configure(s,48000,0,0,NULL));
    for(int j=0;j<10;j++)assert(eq_render(s,&in,(AudioBufferList*)&planar));
    for(int i=0;i<256;i++)assert(l[i]==x[2*i]&&r[i]==0);
    for(int shape=1;shape<=2;shape++){
        double band[]={shape,2000,6,.707};
        assert(eq_configure(s,48000,-6,1,band));
        for(int i=0;i<512;i++)x[i]=.1;
        for(int j=0;j<20;j++)assert(eq_render(s,&in,&out));
        assert(fabs(y[0]-(shape==1?.1:.1*pow(10,-6./20)))<.00001);
    }
    eq_free(s);puts("Stereo EQ, invalid settings, shelving and bypass passed");
}
