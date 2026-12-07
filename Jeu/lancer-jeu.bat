@echo off
rem Lance le jeu : petit serveur local + ouverture du navigateur.
rem (Le navigateur refuse de lire les fichiers JSON si on ouvre index.html par double-clic.)
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python est introuvable. Installe-le depuis https://www.python.org puis relance ce fichier.
  pause
  exit /b 1
)
echo Jeu disponible sur http://localhost:8123
echo Ferme cette fenetre pour arreter le serveur.
start "" cmd /c "timeout /t 1 >nul & start http://localhost:8123/"
python tools\serve.py 8123
