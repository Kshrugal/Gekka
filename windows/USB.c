// Optional WinUSB transport. Never replaces, detaches, or installs a driver.
#include <windows.h>
#include <setupapi.h>
#include <winusb.h>
#include <initguid.h>
#include <usbiodef.h>
#include "protocol.h"
static int exchange(void *ctx,uint8_t type,uint8_t request,uint16_t index,uint8_t *bytes){
    WINUSB_SETUP_PACKET setup={type,request,0,index,7};
    ULONG count=0;
    return WinUsb_ControlTransfer(ctx,setup,bytes,7,&count,NULL)?(int)count:-1;
}
static int matches(WINUSB_INTERFACE_HANDLE usb,int model){
    USB_DEVICE_DESCRIPTOR d;
    ULONG n=0;
    if(!WinUsb_GetDescriptor(usb,USB_DEVICE_DESCRIPTOR_TYPE,0,0,(PUCHAR)&d,sizeof d,&n)||n!=sizeof d)return 0;
    if(d.idVendor!=0x0666&&!(model==2&&d.idVendor==0x2fc6&&d.idProduct==0xf0f0))return 0;
    WCHAR product[130]={0};
    if(!d.iProduct||!WinUsb_GetDescriptor(usb,USB_STRING_DESCRIPTOR_TYPE,d.iProduct,0x409,(PUCHAR)product,256,&n)||n<4)return 0;
    const WCHAR *names[]={NULL,L"TANCHJIM-LUNA",L"TANCHJIM-LUNA AT",L"TANCHJIM-SPACE"};
    return !_wcsicmp(product+1,names[model]);
}
__declspec(dllexport) int gk_run(int model,int key,int value,int *state){
    if(model<1||model>3)return -1;
    HDEVINFO list=SetupDiGetClassDevsW(&GUID_DEVINTERFACE_USB_DEVICE,NULL,NULL,DIGCF_PRESENT|DIGCF_DEVICEINTERFACE);
    if(list==INVALID_HANDLE_VALUE)return 0;
    SP_DEVICE_INTERFACE_DATA iface={sizeof iface};
    HANDLE file=INVALID_HANDLE_VALUE;
    WINUSB_INTERFACE_HANDLE usb=NULL;
    int count=0;
    for(DWORD i=0;SetupDiEnumDeviceInterfaces(list,NULL,&GUID_DEVINTERFACE_USB_DEVICE,i,&iface);i++){
        DWORD size=0;
        SetupDiGetDeviceInterfaceDetailW(list,&iface,NULL,0,&size,NULL);
        if(!size)continue;
        PSP_DEVICE_INTERFACE_DETAIL_DATA_W detail=malloc(size);
        if(!detail)break;
        detail->cbSize=sizeof *detail;
        HANDLE h=INVALID_HANDLE_VALUE;
        if(SetupDiGetDeviceInterfaceDetailW(list,&iface,detail,size,NULL,NULL)){
            WCHAR *path=detail->DevicePath;
            if(!_wcsnicmp(path,L"\\\\?\\usb#vid_0666&",17)||!_wcsnicmp(path,L"\\\\?\\usb#vid_2fc6&pid_f0f0",25))
                h=CreateFileW(path,GENERIC_WRITE|GENERIC_READ,FILE_SHARE_WRITE|FILE_SHARE_READ,NULL,OPEN_EXISTING,FILE_FLAG_OVERLAPPED,NULL);
        }
        free(detail);
        if(h==INVALID_HANDLE_VALUE)continue;
        WINUSB_INTERFACE_HANDLE candidate=NULL;
        if(WinUsb_Initialize(h,&candidate)&&matches(candidate,model)){
            count++;
            if(count==1){file=h;usb=candidate;continue;}
        }
        if(candidate)WinUsb_Free(candidate);
        CloseHandle(h);
    }
    SetupDiDestroyDeviceInfoList(list);
    if(!usb)return 0;
    ULONG timeout=500;
    WinUsb_SetPipePolicy(usb,0,PIPE_TRANSFER_TIMEOUT,sizeof timeout,&timeout);
    int result=count==1?control(usb,exchange,model,key,value,state):-6;
    WinUsb_Free(usb);
    CloseHandle(file);
    return result;
}
