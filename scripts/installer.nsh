!macro customInstall
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$bin = ''$INSTDIR\resources\bin''; $$p = [Environment]::GetEnvironmentVariable(''Path'',''User''); if (-not $$p) { $$p = '''' }; $$parts = $$p.Split('';'') | Where-Object { $$_ -ne '''' }; if (-not ($$parts | Where-Object { $$_.TrimEnd(''\'') -ieq $$bin.TrimEnd(''\'') })) { [Environment]::SetEnvironmentVariable(''Path'', (($$parts + $$bin) -join '';''), ''User'') }"'
!macroend

!macro customUnInstall
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$bin = ''$INSTDIR\resources\bin''; $$p = [Environment]::GetEnvironmentVariable(''Path'',''User''); if ($$p) { $$parts = $$p.Split('';'') | Where-Object { $$_ -ne '''' -and $$_.TrimEnd(''\'') -ine $$bin.TrimEnd(''\'') }; [Environment]::SetEnvironmentVariable(''Path'', ($$parts -join '';''), ''User'') }"'
!macroend
