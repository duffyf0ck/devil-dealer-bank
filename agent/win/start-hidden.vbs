Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
agentDir = fso.GetParentFolderName(dir)
sh.CurrentDirectory = agentDir
sh.Run "cmd /c npm run listen >> logs\agent.log 2>&1", 0, False
