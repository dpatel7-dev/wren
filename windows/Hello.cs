// "Is it really you?" Asks Windows Hello: your face, your finger, or your PIN. Nerdium only hears yes or no.

using System;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
#if HELLO
using System.Runtime.InteropServices.WindowsRuntime;
using Windows.Foundation;
using Windows.Security.Credentials.UI;
#endif

namespace nerdium
{
    static class Hello
    {
        static DateTime last = DateTime.MinValue;
#if HELLO
        [ComImport, Guid("39E050C3-4E74-441A-8DC0-B81104DF949C"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
        interface IUserConsentVerifierInterop { [return: MarshalAs(UnmanagedType.IInspectable)] object RequestVerificationForWindowAsync(IntPtr window, [MarshalAs(UnmanagedType.HString)] string message, [In] ref Guid riid); }

        /// <summary>Wait for one of Windows' own promises. (The usual "await" for these needs Microsoft's developer kit to be installed.)</summary>
        static Task<T> When<T>(IAsyncOperation<T> op)
        {
            var t = new TaskCompletionSource<T>(); op.Completed = (o, how) => { if (how == AsyncStatus.Completed) t.TrySetResult(o.GetResults()); else t.TrySetException(new Exception("cancelled")); }; return t.Task;
        }
        public static async Task<bool> Can() { if (Window.Testing) return false; try { return await When(UserConsentVerifier.CheckAvailabilityAsync()) == UserConsentVerifierAvailability.Available; } catch { return false; } }
        static async Task<bool> Ask(IntPtr window, string why)
        {
            var f = (IUserConsentVerifierInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(UserConsentVerifier)); var id = typeof(IAsyncOperation<UserConsentVerificationResult>).GUID;
            return await When((IAsyncOperation<UserConsentVerificationResult>)f.RequestVerificationForWindowAsync(window, why, ref id)) == UserConsentVerificationResult.Verified;
        }
#else
        public static Task<bool> Can() { return Task.FromResult(false); }
        static Task<bool> Ask(IntPtr window, string why) { return Task.FromResult(false); }
#endif
        /// <summary>Asks once, and then not again for a minute. On a PC with no Hello and no PIN there's nobody to ask, so it lets you by: the main password is there for that.</summary>
        public static async Task Check(IntPtr window, string why)
        {
            if ((DateTime.UtcNow - last).TotalSeconds < 60 || !await Can()) return;
            if (!await Ask(window, why)) throw new Exception("cancelled"); last = DateTime.UtcNow;
        }
    }
}
