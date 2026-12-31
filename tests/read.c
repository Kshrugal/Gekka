#include "gekka.h"
#include <stdio.h>
int main(void){
    int state[8]={0};
    int status=gk_run(2,GK_READ,0,state);
    printf("status %d\n",status);
    for(int i=0;i<8;i++)printf("%d ",state[i]);
    puts("");
    return status!=1;
}
