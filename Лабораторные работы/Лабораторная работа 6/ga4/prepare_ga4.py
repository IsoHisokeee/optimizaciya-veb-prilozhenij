"""Сборка локальной копии HTML с тегом GA4. Публикация не выполняется."""
import argparse
import re
from pathlib import Path

def build(source, target, stream):
    if not re.fullmatch(r'G-[0-9A-Z]{6,20}', stream):
        raise ValueError('Укажите идентификатор потока в формате G-XXXXXXXXXX')
    if target.exists():
        raise FileExistsError('Для результата нужен новый каталог')
    marker = '<script defer src="js/metrika.js"></script>'
    pages = {}
    for page in sorted(source.glob('*.html')):
        if page.name == 'welcome.html':
            continue
        data = page.read_bytes().decode('utf-8')
        if data.count(marker) != 1 or marker not in data.split('</head>')[0]:
            raise ValueError(f'Проверьте разметку head в {page.name}')
        if 'googletagmanager.com/gtag' in data or 'gtag(' in data:
            raise ValueError(f'Повторное подключение в {page.name}')
        event = ''
        if page.name == 'contacts.html':
            event = """
        if (location.pathname === '/zhilkomservis/contacts.html') {
            gtag('event', 'view_contacts');
        }"""
        tag = f"""<script async src="https://www.googletagmanager.com/gtag/js?id={stream}"></script>
    <script>
        window.dataLayer = window.dataLayer || [];
        function gtag() {{ dataLayer.push(arguments); }}
        gtag('js', new Date());
        gtag('config', '{stream}');{event}
    </script>
    """
        if '\r\n' in data:
            tag = tag.replace('\n','\r\n')
        pages[page.name] = data.replace(marker, tag + marker)
    if not {'contacts.html','index.html','about.html'}.issubset(pages):
        raise ValueError('Не найдены основные страницы проекта')
    target.mkdir(parents=True)
    for name, data in pages.items():
        (target/name).write_bytes(data.encode('utf-8'))
    print(f'Подготовлено страниц: {len(pages)}')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,help='Корень локальной копии zhilkomservis')
    parser.add_argument('target',type=Path,help='Новый каталог изменённых файлов HTML')
    parser.add_argument('stream',help='Идентификатор потока данных GA4')
    args=parser.parse_args()
    build(args.source,args.target,args.stream)
