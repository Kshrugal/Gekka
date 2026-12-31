#include <assert.h>
#include <stdio.h>
#include "protocol.h"
static int last,broken,writes;
static unsigned char data[5][4]={{7},{0},{0,48,0,0},{3,1,2},{0,1}};
static int fake(void *ctx,uint8_t type,uint8_t req,uint16_t index,uint8_t *p){
    assert(index==0x9a0);
    if(type==0x43){
        assert(req==0xa0&&p[0]==0xc1&&p[1]==0xa5);
        last=p[2];
        if(last<0xa0){
            writes++;
            if(broken==2)return 7;
            switch(last){
                case 1:data[3][0]=p[3];break;
                case 2:data[3][1]=p[3];break;
                case 4:data[2][1]=p[3];break;
                case 5:data[2][2]=p[3];data[2][3]=p[4];break;
                case 8:data[4][0]=p[3];break;
                case 9:data[4][1]=p[3];break;
                default:assert(0);
            }
        }
    }else{
        assert(type==0xc3&&req==0xa1&&last>=0xa0&&last<=0xa4);
        p[0]=0xa1;p[1]=0xa5;p[2]=broken==1?0:last;
        memcpy(p+3,data[last-0xa0],4);
    }
    return 7;
}
int main(void){
    int s[8];
    assert(control(NULL,fake,2,0,0,s)==1&&s[3]==51&&writes==0);
    data[1][0]=19;
    data[2][1]=56;
    assert(control(NULL,fake,2,GK_POLL,0,s)==1&&s[3]==49&&s[5]==19&&writes==0);
    data[2][1]=48;
    assert(control(NULL,fake,0,3,60,s)<0);
    assert(control(NULL,fake,2,3,61,s)<0);
    broken=1;assert(control(NULL,fake,2,3,40,s)<0&&writes==0);
    broken=2;assert(control(NULL,fake,2,3,40,s)==-5);
    broken=0;
    int values[]={0,2,0,50,-4,0,1,1};
    for(int i=1;i<=7;i++)if(i!=5)assert(control(NULL,fake,2,i,values[i],s)==1&&s[i]==values[i]);
    assert(data[2][1]==52&&data[2][2]==8&&data[2][3]==0);
    assert(control(NULL,fake,3,7,1,s)==-3);
    puts("Protocol tests passed");
}
