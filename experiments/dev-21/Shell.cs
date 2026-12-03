// Windows/.NET Framework throwaway shell and per-user self-contained installer.
using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using System.Security.Cryptography;

class Shell {
  static string Arg(string[] args, string name, string fallback) {
    int i = Array.IndexOf(args, name); return i >= 0 && i+1 < args.Length ? Path.GetFullPath(args[i+1]) : fallback;
  }
  [STAThread] static int Main(string[] args) {
    try {
#if SETUP
      string root = Arg(args,"--root",Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ACB-Spike"));
      string data = root + "-data";
      string mutexName = "Local\\ACBSpike-" + Hash(root);
      using (var mutex = new Mutex(false,mutexName)) {
        bool held;
        try { held = mutex.WaitOne(0); } catch(AbandonedMutexException) { held = true; }
        if (!held) throw new Exception("Close the running workbench before installation or uninstall.");
        try {
          if (Array.IndexOf(args,"--uninstall") >= 0) {
            if(Directory.Exists(root)) Directory.Delete(root,true);
            // Data is deliberately outside the package. Explicit cleanup only.
            if(Array.IndexOf(args,"--delete-data")>=0 && Directory.Exists(data)) Directory.Delete(data,true);
            return 0;
          }
          string stage = root + ".staging";
          string backup = root + ".previous";
          if(Directory.Exists(stage) || Directory.Exists(backup)) throw new Exception("Previous install interrupted; inspect staging/previous before retrying.");
          Directory.CreateDirectory(stage);
          try {
            foreach(string name in new[]{"node.exe","Board.exe","service.cjs","version.txt"}) {
              using(var source=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
              using(var target=File.Create(Path.Combine(stage,name))) source.CopyTo(target);
            }
            Directory.CreateDirectory(data);
            if(Array.IndexOf(args,"--fail-upgrade")>=0) throw new Exception("Injected failure before atomic replacement");
            if(Directory.Exists(root)) Directory.Move(root,backup);
            try {
              if(Array.IndexOf(args,"--fail-commit")>=0) throw new Exception("Injected commit failure after moving previous version");
              Directory.Move(stage,root);
            }
            catch { if(Directory.Exists(backup)) Directory.Move(backup,root); throw; }
            if(Directory.Exists(backup)) Directory.Delete(backup,true);
          } finally { if(Directory.Exists(stage)) Directory.Delete(stage,true); }
        } finally { mutex.ReleaseMutex(); }
      }
      if(Array.IndexOf(args,"--no-launch")<0) Process.Start(new ProcessStartInfo(Path.Combine(root,"Board.exe")){UseShellExecute=true});
      return 0;
#else
      string root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
      using(var mutex = new Mutex(false,"Local\\ACBSpike-"+Hash(root))) {
        bool held;
        try { held=mutex.WaitOne(0); } catch(AbandonedMutexException) { held=true; }
        if(!held) return 0;
        try {
          Application.EnableVisualStyles();
          var form=new Form { Text="AI Collaboration Board — DEV-21", Width=960, Height=640 };
          var browser=new WebBrowser {Dock=DockStyle.Fill, ScriptErrorsSuppressed=true};
          form.Controls.Add(browser);
          string data=root+"-data"; Directory.CreateDirectory(data);
          Action<string> evidence=(value)=>File.AppendAllText(Path.Combine(data,"shell-evidence.txt"),DateTime.UtcNow.ToString("o")+" "+value+Environment.NewLine);
          browser.DocumentCompleted+=(s,e)=> {
            string body=browser.Document==null || browser.Document.Body==null ? "" : browser.Document.Body.InnerText;
            evidence(body.Contains("Protected local workbench") ? "protected-workbench-rendered" : "document-loaded-without-workbench path="+e.Url.AbsolutePath+" body="+body.Substring(0,Math.Min(120,body.Length)));
            // Exercise the real FormClosed cleanup after a real authenticated load.
            if(body.Contains("Protected local workbench") && Array.IndexOf(args,"--smoke-close")>=0)
              form.BeginInvoke(new Action(()=>form.Close()));
          };
          Process child=null;
          Action start=()=> {
            if(child!=null) { try { if(!child.HasExited) child.Kill(); } catch {} child.Dispose(); }
            var info=new ProcessStartInfo(Path.Combine(root,"node.exe"),"\""+Path.Combine(root,"service.cjs")+"\"") {
              UseShellExecute=false, CreateNoWindow=true, RedirectStandardInput=true, RedirectStandardOutput=true,
              WorkingDirectory=root
            };
            child=Process.Start(info);
            byte[] random=new byte[32]; using(var rng=RandomNumberGenerator.Create()) rng.GetBytes(random);
            string secret=BitConverter.ToString(random).Replace("-","");
            child.StandardInput.WriteLine(secret); child.StandardInput.Flush();
            var read=child.StandardOutput.ReadLineAsync();
            if(!read.Wait(10000)) { child.Kill(); throw new Exception("Local service startup timed out"); }
            int port=int.Parse(read.Result);
            evidence("service-started pid="+child.Id+" port="+port);
            browser.Navigate("http://127.0.0.1:"+port+"/bootstrap",null,System.Text.Encoding.ASCII.GetBytes("bootstrap=1"),"Content-Type: application/x-www-form-urlencoded\r\nX-Bootstrap: "+secret+"\r\n");
          };
          start();
          var timer=new System.Windows.Forms.Timer {Interval=1000};
          timer.Tick+=(s,e)=> { if(child.HasExited) { timer.Stop(); try {start(); timer.Start();} catch(Exception ex) {MessageBox.Show(ex.Message);} } };
          timer.Start();
          form.FormClosed+=(s,e)=> { timer.Stop(); if(child!=null) {if(!child.HasExited) child.Kill(); child.Dispose();} };
          Application.Run(form);
          return 0;
        } finally {mutex.ReleaseMutex();}
      }
#endif
    } catch(Exception ex) { if(Array.IndexOf(args,"--no-launch")<0) MessageBox.Show(ex.Message,"ACB spike"); Console.Error.WriteLine(ex.Message); return 1; }
  }
  static string Hash(string value) {using(var sha=SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(System.Text.Encoding.UTF8.GetBytes(value.ToLowerInvariant()))).Replace("-","");}
}
