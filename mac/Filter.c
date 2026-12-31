#include "Filter.h"
#include <math.h>
#include <stdlib.h>
#include <stdatomic.h>
#include <string.h>
#include <os/lock.h>

typedef struct { double b0,b1,b2,a1,a2,z1[2],z2[2]; } Biquad;
typedef struct { Biquad filters[20]; double scale; int count; } Bank;
struct EQState {
    Bank active,previous,next;
    os_unfair_lock lock;
    atomic_bool changed;
    int fade, length;
};
EQState *eq_create(void){ return calloc(1,sizeof(EQState)); }
void eq_free(EQState *s){ free(s); }

// RBJ cookbook coefficients. Parameter order: shape, frequency, gain, Q.
int eq_configure(EQState *s,double rate,double trim,int n,const double *params){
    if(!s||n<0||n>20||!isfinite(rate)||rate<32000||rate>768000||
       !isfinite(trim)||trim>0||trim< -60)return 0;
    Bank bank={.count=n,.scale=pow(10,trim/20)};
    for(int i=0;i<n;i++){
        const double *v=params+i*4;
        double type=v[0],f=v[1],g=v[2],q=v[3];
        if(!(f>=10&&f<rate*.5&&g>=-24&&g<=24&&q>=.1&&q<=20))return 0;
        double a=pow(10,g/40),w=2*M_PI*f/rate,c=cos(w),alpha=sin(w)/(2*q);
        double x=a+1,y=a-1,z=2*sqrt(a)*alpha,d;
        Biquad *b=&bank.filters[i];
        if(type==0){
            d=1+alpha/a;
            b->b0=1+alpha*a;b->b1=-2*c;b->b2=1-alpha*a;b->a1=-2*c;b->a2=1-alpha/a;
        }else if(type==1){
            d=x+y*c+z;
            b->b0=a*(x-y*c+z);b->b1=2*a*(y-x*c);b->b2=a*(x-y*c-z);
            b->a1=-2*(y+x*c);b->a2=x+y*c-z;
        }else if(type==2){
            d=x-y*c+z;
            b->b0=a*(x+y*c+z);b->b1=-2*a*(y+x*c);b->b2=a*(x+y*c-z);
            b->a1=2*(y-x*c);b->a2=x-y*c-z;
        }else return 0;
        b->b0/=d;b->b1/=d;b->b2/=d;b->a1/=d;b->a2/=d;
    }
    os_unfair_lock_lock(&s->lock);
    s->next=bank;
    if(!s->length)s->length=(int)(rate*.018);
    atomic_store(&s->changed,1);
    os_unfair_lock_unlock(&s->lock);
    return 1;
}
static inline double apply(Bank *bank,double x,int ch){
    x*=bank->scale;
    for(int i=0;i<bank->count;i++){
        Biquad *b=&bank->filters[i];
        double y=b->b0*x+b->z1[ch];
        b->z1[ch]=b->b1*x-b->a1*y+b->z2[ch];
        b->z2[ch]=b->b2*x-b->a2*y;
        x=y;
    }
    return x;
}
static int stereo(const AudioBufferList *b,float **ptr,int *stride){
    if(!b||!b->mNumberBuffers)return 0;
    const AudioBuffer *a=b->mBuffers;
    if(!a->mData)return 0;
    ptr[0]=a->mData;*stride=a->mNumberChannels;
    if(*stride==2&&b->mNumberBuffers==1)ptr[1]=ptr[0]+1;
    else if(*stride==1&&b->mNumberBuffers==2&&a[1].mData&&a[1].mNumberChannels==1&&a[1].mDataByteSize==a->mDataByteSize)ptr[1]=a[1].mData;
    else return 0;
    return a->mDataByteSize/(sizeof(float)*(*stride));
}
int eq_render(EQState *s,const AudioBufferList *input,AudioBufferList *output){
    float *in[2],*out[2];int si,so;
    int frames=stereo(input,in,&si);
    if(!s||!frames||frames!=stereo(output,out,&so))return 0;
    if(!s->fade&&atomic_load(&s->changed)&&os_unfair_lock_trylock(&s->lock)){
        s->previous=s->active;s->active=s->next;s->fade=s->length;
        atomic_store(&s->changed,0);
        os_unfair_lock_unlock(&s->lock);
    }
    for(int i=0;i<frames;i++){
        for(int ch=0;ch<2;ch++){
            double x=in[ch][i*si];if(!isfinite(x))x=0;
            double y=apply(&s->active,x,ch);
            if(s->fade)y+=(apply(&s->previous,x,ch)-y)*s->fade/s->length;
            out[ch][i*so]=isfinite(y)?fmax(-1,fmin(1,y)):0;
        }
        if(s->fade)s->fade--;
    }
    return 1;
}
