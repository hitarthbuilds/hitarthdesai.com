"""Every cover the site uses: which scene, which ground, where the camera stands."""
import json, zlib, sys
# Glow tints from the first, heat-coloured set of covers. The renderer now lights every ink cover with the same red
# glow and ignores them; they stay so the job lines read as before.
E=[1,.36,.1];R=[.95,.2,.5];V=[.45,.2,1];B=[.12,.4,1];I=[.4,.8,1];W=[1,.75,.4]
D={0:([.62,.2,6.4],[.3,.5,.5],[4,0,0,0]),1:([.5,.62,6.2],[0,.4,0],[0]*4),2:([.4,.16,6.8],[0,1.35,0],[.5,0,0,0]),3:([.5,.52,6.0],[.35,.45,0],[0]*4),4:([.7,.2,7],[0,.75,0],[0]*4),
 5:([.6,.46,6.4],[0,.42,0],[12,0,0,0]),6:([.55,.42,6.6],[.1,.55,0],[0]*4),7:([.45,.14,7],[0,.7,0],[0]*4),8:([.3,.16,6.6],[0,.6,0],[0]*4),9:([.55,.2,7.4],[0,.75,0],[0]*4),
 10:([.5,.6,6],[0,.15,-.1],[0]*4),11:([.5,.24,6.6],[0,.6,0],[0]*4),12:([.5,.12,5.8],[0,1.35,0],[0]*4),13:([.4,.16,6.8],[0,.7,0],[0]*4),14:([.5,.3,6.6],[0,.55,0],[1.2,0,0,0]),
 15:([.9,.22,5.2],[.3,.5,0],[0]*4),16:([.3,.44,6.8],[0,.7,.1],[0]*4),17:([.35,.1,8.2],[0,1.05,0],[.65,0,0,0]),18:([.75,.26,6.6],[0,.5,0],[0]*4),19:([.5,.34,6.8],[0,.7,0],[.6,0,0,0]),
 20:([.45,.26,5.6],[0,.6,-.1],[0]*4)}
INK,CHALK,PEACH=0,1,3
def job(name,scene,ground,tint=None,**kw):
    cam,tg,p=D[scene]
    j={"name":name,"scene":scene,"ground":ground,"cam":list(cam),"target":list(tg),"p":list(p),"aperture":.08 if scene==15 else .04}
    if tint: j["glowA"],j["glowB"]=tint
    for k,v in kw.items():
        if k=="az": j["cam"][0]=v
        elif k=="el": j["cam"][1]=v
        elif k=="dist": j["cam"][2]=v
        else: j[k]=v
    j.setdefault("seed",(zlib.crc32(name.encode())%1000)/100.0)
    return j
notes=[
 job("rollback-safe-migrations-seerflow",18,CHALK),
 job("report-that-never-finished-quadratic-seerflow",5,INK,(B,I),p=[7,0,0,0]),
 job("immutable-forecast-snapshots-seerflow",16,CHALK),
 job("one-payout-per-utr-seerflow",0,PEACH,p=[2,0,0,0],az=-.55,target=[-.3,.5,.5]),
 job("whose-problem-is-it-connection-health-seerflow",12,INK,(V,B)),
 job("dead-letter-queues-llm-extraction-pipelines",0,INK,(E,V)),
 job("constrained-decoding-vs-post-hoc-validation-llm-extraction",1,CHALK),
 job("backpressure-retry-budgets-llm-services",17,PEACH,az=-.3),
 job("ai-explains-backend-computes-seerflow",2,INK,(B,R),heat=[-.3,1.6,.1,0]),
 job("confidence-scores-llm-extraction",4,PEACH),
 job("title-is-a-label-product-identity-seerflow",6,PEACH),
 job("reconciliation-exceptions-seerflow",8,INK,(R,V)),
 job("synthetic-data-eval-sets-llm",20,CHALK),
 job("profiling-latency-llm-document-pipelines",19,INK,(E,R)),
 job("refused-is-not-wrong-password-seerflow",7,INK,(V,B)),
 job("one-calculation-many-screens-seerflow",9,INK,(E,V),glow=.2),
 job("count-parcels-not-rows-metric-registry-seerflow",18,INK,(B,I),az=-.7),
 job("order-code-is-not-cash-column-matching-seerflow",4,CHALK,az=-.6),
 job("signed-edge-relay-seerflow",10,INK,(E,V),glow=.16),
 job("test-suite-ran-out-of-memory-seerflow",15,INK,(E,R),glow=.22),
 job("schema-drift-llm-pipelines",14,CHALK,heat=[-.35,1.7,.1,0]),
 job("provider-ingestion-normalized-facts-seerflow",3,INK,(W,E),az=-.2,el=.4,dist=6.4,target=[.1,.5,0],glow=.3),
 job("deterministic-structured-outputs-production-llm-pipelines",10,CHALK),
 job("settlement-lag-quantiles-seerflow",19,CHALK,p=[2.4,0,0,0]),
 job("delivered-is-not-paid-cod-seerflow",8,PEACH,heat=[.4,.55,.1,0]),
 job("same-orders-return-rate-forecast-seerflow",13,INK,(V,B),az=-.35,tiles=384,samples=32),  # the spring over a mirror floor is the slowest scene by far (about 17 minutes): small tiles keep the GPU from timing out
 job("pull-dont-wait-easebuzz-payouts-seerflow",2,CHALK,p=[2.6,0,0,0]),
 job("wait-after-the-work-debounce-seerflow",17,INK,(R,V),glow=.24),
 job("beyond-prompt-engineering-ai-systems-layer",12,CHALK),
 job("zero-round-trip-extraction-noisy-llm-ocr-output",6,CHALK,az=.3),
 job("same-name-older-rule-calculation-version-seerflow",14,INK,(R,V),p=[-1.7,0,0,0],heat=[.1,.85,.1,0]),
 job("settled-statuses-allowlist-seerflow",1,INK,(V,B),az=.3),
 job("handful-of-fields-whole-rows-memory-seerflow",5,CHALK,p=[3,0,0,0],az=.35),
 job("msgspec-pydantic-dataclasses-llm-validation",11,INK,(W,E),glow=.22),
 job("returned-item-cost-back-on-shelf-seerflow",16,INK,(R,E),az=-.3),
 job("unknown-is-not-zero-cash-forecast-seerflow",9,CHALK,az=.82,el=.26),
 job("ask-the-last-payout-money-owed-seerflow",11,PEACH,az=.3),
 job("killed-mid-sync-page-cursor-seerflow",16,PEACH,az=-.5),
]
for j in notes: j["kind"]="note"
proj=[
 job("confident-extract",6,INK,(E,V),dist=6.0,seed=1.7),
 job("promptcrucible",3,INK,(E,R),glow=.2,seed=1.7,dist=5.4,el=.56,target=[.3,.5,0]),
 job("answerrank-ai",4,INK,(V,B),seed=1.7),
 job("autodataset-lab",5,INK,(R,V),seed=1.7),
]
for j in proj: j["kind"]="project"
# Services are shown in a tall 4:5 slot, so they are rendered upright with the camera further back.
svc=[
 job("svc-arch",7,INK,(E,V),dist=7.9),
 job("svc-consultancy",8,CHALK,heat=[.05,.9,.1,0],dist=9.2),
 job("svc-websites",9,INK,(R,V),az=.5,dist=9.2),
 job("svc-software",10,INK,(V,B),az=.45,dist=9.2),
 job("svc-saas",11,PEACH,dist=8.2),
 job("svc-ai",12,INK,(B,I),seed=5.1,dist=8.9),
]
for j in svc: j["kind"]="service"
allj=notes+proj+svc
ALT={0:"A row of polished steel pegs with one set apart and banded in red.",
1:"A steel stencil plate with shapes cut out of it, a steel ball resting in one and one end lacquered red.",
2:"Two linked rings, one black and one polished steel with a band of red.",
3:"A black crucible glowing red beside three ingots in steel, red and black.",
4:"Six steel pillars rising in height, the tallest banded in red.",
5:"A grid of steel cubes with one lifted out and turned, a corner of the grid lacquered red.",
6:"A steel block with a shaped pocket and the matching piece lifted out of it, banded in red and black.",
7:"An arch of steel blocks with a red keystone.",
8:"A steel bar balanced on a black sphere, a cube on one end and a ball on the other.",
9:"Three window frames standing in a row: one steel, one red, one black.",
10:"Two meshed gears, the larger one toothed in red.",
11:"Three stacks of steel discs, three, five and eight high, with red discs among them.",
12:"A steel ball joined by thin rods to smaller balls around it, one of them red.",
13:"A steel spring bent into an arch, banded in red and black.",
14:"A twisted square steel bar resting on two black blocks, with a band of red.",
15:"A knurled steel bar sleeve in close-up, with a band of red.",
16:"Thin steel plates fanned open like pages, one edged in red.",
17:"A Newton's cradle with one ball swung out.",
18:"A staircase of blocks in steel, black and red.",
19:"A rippled steel sheet with a band of red across its crests.",
20:"A pyramid of polished steel balls."}
if len(sys.argv)>3:
    json.dump({j["name"]:ALT[j["scene"]] for j in allj},open(sys.argv[3],"w"),indent=1)
mode=sys.argv[1] if len(sys.argv)>1 else "final"
for j in allj:
    wide,tall=j["kind"]=="project",j["kind"]=="service"
    if mode=="preview": j.update(w=400 if tall else 600,h=500 if tall else 375 if wide else 400,samples=14)
    else:
        j.update(w=1280 if tall else 2000 if wide else 1800,h=1600 if tall else 1250 if wide else 1200)
        j.setdefault("samples",40); j.setdefault("tiles",16)
json.dump(allj,open(sys.argv[2],"w"))
print(len(allj))
