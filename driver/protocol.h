// ComTrue EP0 interoperability reference: see NOTICE.md.
#include "gekka.h"
#include <string.h>
#ifdef _WIN32
#include <windows.h>
#define pause_ms(n) Sleep(n)
#else
#include <unistd.h>
#define pause_ms(n) usleep((n)*1000)
#endif
typedef int (*transfer)(void *, uint8_t, uint8_t, uint16_t, uint8_t *);
static int query(void *ctx, transfer io, int code, uint8_t *response, int length) {
    for (int i=0;i<2;i++) {
        uint8_t packet[7]={0xc1,0xa5,code};
        if(io(ctx,0x43,0xa0,0x09a0,packet)!=7) return 0;
        pause_ms(i?35:15);
        memset(response,0,7);
        if(io(ctx,0xc3,0xa1,0x09a0,response)>=length && response[0]==0xa1 &&
           response[1]==0xa5 && response[2]==code) return 1;
    }
    return 0;
}
static int attenuation(int level) {
    static const int low[]={255,220,200,190,182,174,166,158,150,144,138,132,126,120,114};
    if(level<15)return low[level];
    if(level<20)return 100+2*(20-level);
    if(level<=40)return 120-level;
    if(level<=46)return 80-2*(level-40);
    if(level<=54)return 68-4*(level-46);
    return 6*(60-level);
}
static int telemetry(void *ctx,transfer io,int *s){
    uint8_t r[7];
    s[GK_RATE]=s[GK_VOLUME]=s[GK_BALANCE]=-100;
    if(query(ctx,io,0xa1,r,4))s[GK_RATE]=r[3];
    pause_ms(20);
    if(query(ctx,io,0xa2,r,7)){
        for(int i=0;i<=60;i++)if(attenuation(i)==r[4])s[GK_VOLUME]=i;
        if(r[5]<=24 && r[6]<=24 && !(r[5] && r[6]))s[GK_BALANCE]=(r[6]-r[5])/2;
    }
    return s[GK_VOLUME]>=0;
}
static int snapshot(void *ctx,transfer io,int model,int *s) {
    uint8_t r[7];
    for(int i=0;i<GK_COUNT;i++)s[i]=-100;
    if(!query(ctx,io,0xa0,r,4))return 0;
    s[0]=r[3];
    pause_ms(20);
    telemetry(ctx,io,s);
    pause_ms(20);
    if(!query(ctx,io,0xa3,r,6)||r[3]>4||r[4]>1)return 0;
    s[GK_FILTER]=r[3]; s[GK_GAIN]=r[4];
    pause_ms(20);
    if(query(ctx,io,0xa4,r,5)){
        if(r[3]<=1)s[GK_AMP]=r[3];
        if(s[0]>=(model==3?9:7)&&r[4]<=1)s[GK_DRE]=1-r[4];
    }
    return 1;
}
static int control(void *ctx,transfer io,int model,int key,int value,int *s){
    if(key==GK_POLL)return telemetry(ctx,io,s)?1:-2;
    const int limits[]={0,4,1,60,12,1,1,1};
    const int codes[]={0,1,2,4,5,6,8,9};
    if(model<1||model>3||key<0||key==GK_RATE||key>=GK_COUNT||value>limits[key]||value<(key==GK_BALANCE?-12:0))return -1;
    if(!snapshot(ctx,io,model,s))return -2;
    if(!key||s[key]==value)return 1;
    if(s[key]==-100)return -3;
    uint8_t packet[7]={0xc1,0xa5,codes[key],value};
    switch(key){
        case GK_VOLUME: packet[3]=attenuation(value);break;
        case GK_BALANCE:packet[3]=value<0?-2*value:0;packet[4]=value>0?2*value:0;break;
        case GK_RATE:return -1;
        case GK_DRE:packet[3]=1-value;break;
    }
    pause_ms(20);
    if(io(ctx,0x43,0xa0,0x09a0,packet)!=7)return -4;
    pause_ms(55);
    return snapshot(ctx,io,model,s)&&s[key]==value?1:-5;
}
