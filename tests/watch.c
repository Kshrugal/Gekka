#include "gekka.h"
#include <stdio.h>
#include <unistd.h>
#include <time.h>
int main(void){
    int s[8],last=-1,rate=-1;
    for(int i=0;i<30;i++){
        double t=clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)/1e6;
        if(gk_run(2,GK_POLL,0,s)!=1)return 1;
        if(last!=s[3]||rate!=s[5]||i==29)
            printf("sample %d level %d rate code %02x latency %.1f ms\n",i,s[3],s[5],clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)/1e6-t);
        last=s[3];rate=s[5];usleep(180000);
    }
}
