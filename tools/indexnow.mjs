// Tells Bing, Yandex and the other IndexNow search engines which pages exist, so a new post is
// picked up in minutes, not at the next crawl. Run it after a deploy:  npm run indexnow
//
// The key is not a secret: it is the name of a text file this site serves, which is how the
// search engines check that the request comes from the site's owner.
const HOST = "hitarthdesai.com";
const KEY = "cecd81ec73bf37b52bba127e8520a183";

const xml = await (await fetch(`https://${HOST}/sitemap.xml`)).text();
const urlList = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]))];
if (urlList.length === 0) throw new Error("The sitemap lists no pages.");

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`${urlList.length} pages sent. IndexNow answered ${res.status} ${res.statusText}.`);
if (!res.ok) process.exitCode = 1;
