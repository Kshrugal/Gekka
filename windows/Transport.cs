using System.Runtime.InteropServices;
using System.Text;

// Trace the audio endpoint up the PnP tree. The endpoint display name is user-editable.
static class Transport
{
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)]
    static extern uint CM_Locate_DevNodeW(out uint node, string id, uint flags);
    [DllImport("cfgmgr32.dll")]
    static extern uint CM_Get_Parent(out uint parent, uint node, uint flags);
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)]
    static extern uint CM_Get_Device_IDW(uint node, StringBuilder id, uint size, uint flags);

    public static string ForEndpoint(string id)
    {
        if (CM_Locate_DevNodeW(out var node, @"SWD\MMDEVAPI\" + id, 0) != 0) return "";
        var buffer = new StringBuilder(512);
        for (var depth = 0; depth < 12 && CM_Get_Parent(out var parent, node, 0) == 0; depth++)
        {
            node = parent;
            if (CM_Get_Device_IDW(node, buffer, 512, 0) != 0) break;
            var bus = buffer.ToString().Split('\\')[0].ToUpperInvariant();
            if (bus.StartsWith("BTH") || bus.StartsWith("BLUETOOTH")) return "Bluetooth";
            if (bus == "USB") return "USB";
            if (bus == "HDAUDIO" || bus == "INTELAUDIO") return "HD Audio";
            if (bus == "PCI") return "PCI";
        }
        return "";
    }
}
