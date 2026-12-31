#include <CoreFoundation/CoreFoundation.h>
#include <IOKit/IOCFPlugIn.h>
#include <IOKit/usb/IOUSBLib.h>
#include "protocol.h"
static int exchange(void *ctx,uint8_t type,uint8_t request,uint16_t index,uint8_t *bytes){
    IOUSBDeviceInterface **device=ctx;
    IOUSBDevRequestTO req={.bmRequestType=type,.bRequest=request,.wIndex=index,
        .wLength=7,.pData=bytes,.noDataTimeout=500,.completionTimeout=500};
    return (*device)->DeviceRequestTO(device,&req)==kIOReturnSuccess?(int)req.wLenDone:-1;
}
static int match(io_service_t service,int model){
    CFNumberRef vid=IORegistryEntryCreateCFProperty(service,CFSTR("idVendor"),NULL,0);
    int vendor=0;
    if(vid){ CFNumberGetValue(vid,kCFNumberIntType,&vendor); CFRelease(vid); }
    if(vendor!=0x0666){
        if(vendor!=12230||model!=2)return 0;
        CFNumberRef pid=IORegistryEntryCreateCFProperty(service,CFSTR("idProduct"),NULL,0);
        int productID=0;
        if(pid){CFNumberGetValue(pid,kCFNumberIntType,&productID);CFRelease(pid);}
        if(productID!=61680)return 0;
    }
    CFStringRef product=IORegistryEntryCreateCFProperty(service,CFSTR("USB Product Name"),NULL,0);
    if(!product)return 0;
    const CFStringRef names[]={NULL,CFSTR("TANCHJIM-LUNA"),CFSTR("TANCHJIM-LUNA AT"),CFSTR("TANCHJIM-SPACE")};
    int ok=CFStringCompare(product,names[model],kCFCompareCaseInsensitive)==kCFCompareEqualTo;
    CFRelease(product);
    return ok;
}
int gk_run(int model,int key,int value,int *state){
    if(model<1||model>3)return -1;
    io_iterator_t iter;
    if(IOServiceGetMatchingServices(kIOMainPortDefault,IOServiceMatching("IOUSBHostDevice"),&iter))return 0;
    io_service_t found=0,next;
    int matches=0;
    while((next=IOIteratorNext(iter))){
        if(match(next,model)){matches++;if(!found){found=next;continue;}}
        IOObjectRelease(next);
    }
    IOObjectRelease(iter);
    if(!found)return 0;
    if(matches!=1){IOObjectRelease(found);return -6;}
    IOCFPlugInInterface **plugin=NULL;
    SInt32 score=0;
    IOReturn result=IOCreatePlugInInterfaceForService(found,kIOUSBDeviceUserClientTypeID,kIOCFPlugInInterfaceID,&plugin,&score);
    IOObjectRelease(found);
    if(result||!plugin)return -7;
    IOUSBDeviceInterface **dev=NULL;
    HRESULT hr=(*plugin)->QueryInterface(plugin,CFUUIDGetUUIDBytes(kIOUSBDeviceInterfaceID),(LPVOID*)&dev);
    (*plugin)->Release(plugin);
    if(hr||!dev)return -7;
    int status=control(dev,exchange,model,key,value,state);
    (*dev)->Release(dev);
    return status;
}
