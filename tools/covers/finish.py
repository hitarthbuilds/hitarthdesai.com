"""Turn a folder of renders into the site's cover files.
usage: python3 finish.py <jobs.json> <renders dir> <public dir>
Notes go to media/notes/<slug>.webp (1600 wide) and <slug>-s.webp (720 wide); projects (2000 wide) and services (1280 wide, upright) to media/specimens/."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from post import finish

jobs, src, public = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
os.makedirs(f"{public}/media/notes", exist_ok=True)
os.makedirs(f"{public}/media/specimens", exist_ok=True)
for j in jobs:
    png = f"{src}/{j['name']}.png"
    if not os.path.exists(png):
        print("missing", j["name"]); continue
    if j["kind"] == "note":
        finish(png, [(1600, f"{public}/media/notes/{j['name']}.webp", 82), (720, f"{public}/media/notes/{j['name']}-s.webp", 80)])
    elif j["kind"] == "project":
        finish(png, [(2000, f"{public}/media/specimens/{j['name']}.webp", 84)])
    else:
        finish(png, [(1280, f"{public}/media/specimens/{j['name']}.webp", 82)])
print("done")
