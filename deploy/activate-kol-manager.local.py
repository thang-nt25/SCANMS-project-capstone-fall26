from pathlib import Path
import tarfile
import subprocess
import time
import urllib.request

root=Path("/opt/scanms")
stage=root/".kol-shop-manager-review-20261129"
stage.mkdir(exist_ok=True)
container="scanms-backend-1"
archive=root/"kol-manager-review.local.tar.gz"
def run(*args):
 subprocess.run(args,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
files=[]
with tarfile.open(archive) as bundle:
 for member in bundle.getmembers():
  if not member.isfile() or ".." in Path(member.name).parts or Path(member.name).is_absolute():
   raise RuntimeError("Invalid release entry")
  target=stage/member.name
  target.parent.mkdir(parents=True,exist_ok=True)
  target.write_bytes(bundle.extractfile(member).read())
  files.append(member.name)
runtime=[name for name in files if name.startswith("dist/")]
for name in runtime:
 previous=stage/"previous"/name
 previous.parent.mkdir(parents=True,exist_ok=True)
 try: run("docker","cp",f"{container}:/app/{name}",str(previous))
 except subprocess.CalledProcessError:
  if "review-kol-coupon.dto.js" not in name: raise
for name in files:
 destination=root/"backend"/("deploy-dist/"+name[5:] if name.startswith("dist/") else name)
 destination.parent.mkdir(parents=True,exist_ok=True)
 if destination.exists():
  backup=stage/"previous-persistent"/name
  backup.parent.mkdir(parents=True,exist_ok=True)
  backup.write_bytes(destination.read_bytes())
 destination.write_bytes((stage/name).read_bytes())
try:
 for name in runtime: run("docker","cp",str(stage/name),f"{container}:/app/{name}")
 run("docker","restart",container)
 for attempt in range(30):
  try:
   with urllib.request.urlopen("https://api.scanms.io.vn/api/health",timeout=4) as response:
    if response.status==200:
     print("Coupon Shop then Manager API active; health HTTP 200")
     break
  except Exception: pass
  time.sleep(2)
 else: raise RuntimeError("Health check did not recover")
except Exception:
 for name in runtime:
  previous=stage/"previous"/name
  if previous.exists():run("docker","cp",str(previous),f"{container}:/app/{name}")
 run("docker","restart",container)
 raise
