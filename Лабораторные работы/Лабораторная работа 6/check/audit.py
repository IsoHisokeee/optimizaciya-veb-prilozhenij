from lxml import etree,html
from subprocess import check_output
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from datetime import datetime
import csv
base='https://isohisokeee.github.io/zhilkomservis/'
folder=Path(__file__).resolve().parent
def get(u):
    raw=check_output(['curl.exe','--max-time','20','--retry','2','-sSL','-w','%{http_code}',u])
    return int(raw[-3:]),raw[:-3]
def required(u):
    n,b=get(u)
    assert n==200,(u,n)
    return b
xml=required(base+'sitemap.xml')
tree=etree.fromstring(xml,etree.XMLParser(resolve_entities=False,no_network=True))
etree.XMLSchema(etree.parse(str(folder/'sitemap.xsd'))).assertValid(tree)
urls=tree.xpath('//*[local-name()="loc"]/text()')
assert len(urls)==len(set(urls)) and all(u.startswith(base) for u in urls)
robots=required(base+'robots.txt')
assert 'Sitemap: '+base+'sitemap.xml' in robots.decode().splitlines()
js=required(base+'js/metrika.js')
assert b'114790564' in js
out=folder/'repeat'
out.mkdir(exist_ok=True)
for f,body in [('sitemap.xml',xml),('robots.txt',robots),('metrika.js',js)]:
    (out/f).write_bytes(body)
def check(u):
    status,data=get(u)
    page=html.fromstring(data.decode('utf8'))
    tags=len(page.xpath('//script[@src="js/metrika.js"]'))
    pixel=int('mc.yandex.ru/watch/114790564' in data.decode('utf8'))
    excluded=bool(page.xpath('//meta[@name="robots" and contains(@content,"noindex")]'))
    links=len(page.xpath('//a[@href="contacts.html"]'))
    return (u,status,int(u in urls),int(excluded),tags,pixel,links)
with ThreadPoolExecutor(4) as pool:
    rows=list(pool.map(check,urls+[base+i+'.html' for i in ['auth','profile','welcome']]))
with open(out/'pages.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f,delimiter=';')
    w.writerow(['Адрес','HTTP','В карте','noindex','Подключений metrika.js','Пиксель 114790564','Ссылок на contacts.html'])
    w.writerows(rows)
for r in rows: print(*r)
report=[datetime.now().astimezone().isoformat(timespec="seconds"),base,'sitemap.xml HTTP 200','XSD 0.9 VALID',f'Unique URLs: {len(urls)}','Project robots.txt HTTP 200, Sitemap URL matches',f'Domain root /robots.txt HTTP {get("https://isohisokeee.github.io/robots.txt")[0]}',f'Metrika 114790564: {sum(r[4]==1 and r[5]==1 for r in rows)} pages with exactly one script and fallback pixel']
print(*report,sep='\n')
(out/'validation.txt').write_text('\n'.join(report)+'\n',encoding='utf8')
assert all(r[1]==200 and r[2]!=r[3] for r in rows)
