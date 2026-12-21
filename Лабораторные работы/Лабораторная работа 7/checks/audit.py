from pathlib import Path
from subprocess import check_output
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin
from datetime import datetime
import csv,json
from lxml import etree,html
folder=Path(__file__).resolve().parent
out=folder/'results'
out.mkdir(exist_ok=True)
base='https://isohisokeee.github.io/zhilkomservis/'
def fetch(url):
    return check_output(['curl.exe','--max-time','20','--retry','2','-fsSL',url])
log=[datetime.now().astimezone().isoformat(timespec='seconds')]
for name,u in [('root-robots.txt',urljoin(base,'/robots.txt')),('robots.txt',base+'robots.txt'),('sitemap.xml',base+'sitemap.xml')]:
    content=fetch(u)
    if name.endswith('.txt'):assert 'Sitemap: '+base+'sitemap.xml' in content.decode().splitlines()
    (out/name).write_bytes(content)
    log.append(f'OK {u}')
s=etree.fromstring(content,etree.XMLParser(resolve_entities=False,no_network=True))
etree.XMLSchema(etree.parse(str(folder/'sitemap.xsd'))).assertValid(s)
urls=s.xpath('//*[local-name()="loc"]/text()')
assert len(urls)==len(set(urls))==9 and all(u.startswith(base) for u in urls)
log.append('Sitemap XSD 0.9 VALID, 9 unique URLs')
with ThreadPoolExecutor(4) as pool:
    pages=dict(zip(urls,pool.map(fetch,urls)))
for u,p in pages.items():
    doc=html.fromstring(p.decode())
    assert 'noindex' not in ''.join(doc.xpath('//meta[@name="robots"]/@content'))
    log.append(f'OK {u}')
rows=[];checked=set()
for path in ('','about.html','contacts.html'):
    url=base+path
    doc=html.fromstring(pages[url].decode())
    def one(expr):
        result=doc.xpath(expr)
        assert len(result)==1 and result[0].strip(),(url,expr,result)
        return result[0].strip()
    title=one('//title/text()')
    desc=one('//meta[@name="description"]/@content')
    keys=one('//meta[@name="keywords"]/@content')
    assert len(title)<=70 and len(desc)<=160
    assert one('//link[@rel="canonical"]/@href')==url
    assert one('//meta[@name="robots"]/@content')=='index, follow'
    assert one('//script[@src="js/metrika.js"]/@src')
    if not path:assert one('//meta[@name="google-site-verification"]/@content')
    for k,v in [('url',url),('title',title),('description',desc),('type','website')]:
        assert one('//meta[@property="og:'+k+'"]/@content')==v
    image=one('//meta[@property="og:image"]/@content')
    assert image.startswith(base)
    assert one('//meta[@property="og:image:alt"]/@content')
    schema=json.loads(one('//script[@type="application/ld+json"]/text()'))
    assert schema['@type']==('BreadcrumbList' if path else 'WebSite')
    if path:
        assert [x['item'] for x in schema['itemListElement']]==[base,url]
        assert [x['position'] for x in schema['itemListElement']]==[1,2]
    h1=one('//h1/text()')
    counts=[len(doc.xpath('//h'+str(i))) for i in [1,2,3]]
    assert min(counts)>0 and counts[0]==1
    imgs=doc.xpath('//img[not(ancestor::noscript)]')
    if path:assert imgs
    for img in imgs:
        assert img.get('alt','').strip()
        checked.add(urljoin(base,img.get('src')))
    checked.add(image)
    rows.append([url,title,len(title),desc,len(desc),keys,h1,*counts,len(imgs),schema['@type'],image])
for col in [1,3,5,6]:assert len(set(row[col] for row in rows))==3
for u in sorted(checked):
    assert u.startswith(base) and len(fetch(u))>100
    log.append('Image OK '+u)
with open(out/'seo.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f,delimiter=';')
    w.writerow(['URL','title','Длина title','description','Длина description','keywords','Заголовок','H1','H2','H3','Изображения с alt','JSON-LD','og:image'])
    w.writerows(rows)
for row in rows:log.append(f'{row[0]} title={row[2]} description={row[4]} H1/H2/H3={row[7:10]} {row[11]} OK')
log.append('PASS')
(out/'validation.txt').write_text('\n'.join(log)+'\n',encoding='utf8')
print(*log,sep='\n')
