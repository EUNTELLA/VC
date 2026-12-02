# Created: 2026-12-02 22:24:33
"""Build editable DOCX and printable HTML from the report Markdown sources."""
from pathlib import Path
from html.parser import HTMLParser
from html import escape
from zipfile import ZipFile, ZIP_DEFLATED
import re
import markdown
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
FONT = Path('C:/Windows/Fonts/malgun.ttf')
NAVY = '20295F'
PAGE_WIDTH = 9900


def architecture():
    canvas = Image.new('RGB', (1600, 620), 'white')
    draw = ImageDraw.Draw(canvas)
    heading = ImageFont.truetype(str(FONT), 42)
    body = ImageFont.truetype(str(FONT), 29)
    small = ImageFont.truetype(str(FONT), 27)
    boxes = [(40,100,'입력','하루 이야기 · 직접 기록'),(580,100,'AI 모델','OpenRouter 선택 모델'),
             (1120,100,'응답 검증','JSON · 시각 · 분류'),(1120,400,'동기화 API','Worker · 계정 · 버전 검사'),
             (580,400,'데이터 저장','localStorage · D1'),(40,400,'화면','홈 · 일정 · 노트 · 통계')]
    for x,y,title,subtitle in boxes:
        draw.rounded_rectangle((x,y,x+440,y+150), 18, fill='#EFF3F9', outline='#20295F', width=3)
        draw.text((x+220,y+46), title, anchor='mm', fill='#20295F', font=heading)
        draw.text((x+220,y+105), subtitle, anchor='mm', fill='#343B4E', font=body)
    def arrow(start,end):
        draw.line((start,end), fill='#20295F', width=5)
        x,y=end
        if end[0] > start[0]: points=[(x,y),(x-17,y-10),(x-17,y+10)]
        elif end[0] < start[0]: points=[(x,y),(x+17,y-10),(x+17,y+10)]
        else: points=[(x,y),(x-10,y-17),(x+10,y-17)]
        draw.polygon(points, fill='#20295F')
    for start,end in [((480,175),(580,175)),((1020,175),(1120,175)),((1340,250),(1340,400)),((1120,475),(1020,475)),((580,475),(480,475))]: arrow(start,end)
    draw.line([(260,100),(260,65),(1340,65)], fill='#8290A8', width=3)
    arrow((1340,65),(1340,100))
    draw.text((800,23),'직접 입력은 AI 단계를 건너뜀',anchor='mt',font=small,fill='#53627A')
    canvas.save(ROOT/'architecture.png')


class Node:
    def __init__(self,tag='',attrs=None): self.tag=tag; self.attrs=dict(attrs or []); self.children=[]
    def text(self): return ''.join(child if isinstance(child,str) else child.text() for child in self.children)


class Tree(HTMLParser):
    def __init__(self): super().__init__(); self.root=Node(); self.stack=[self.root]
    def handle_starttag(self,tag,attrs):
        node=Node(tag,attrs); self.stack[-1].children.append(node)
        if tag not in {'img','br','hr','meta','link'}: self.stack.append(node)
    def handle_endtag(self,tag):
        for index in range(len(self.stack)-1,0,-1):
            if self.stack[index].tag == tag: self.stack=self.stack[:index]; break
    def handle_data(self,data): self.stack[-1].children.append(data)


def run(text,bold=False,color=None,size=None):
    properties='<w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="맑은 고딕"/>'
    if bold: properties+='<w:b/>'
    if color: properties+=f'<w:color w:val="{color}"/>'
    if size: properties+=f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>'
    return f'<w:r><w:rPr>{properties}</w:rPr><w:t xml:space="preserve">{escape(text)}</w:t></w:r>'


class Docx:
    def __init__(self):
        self.relationships=[('rId1','styles','styles.xml',False),('rId2','footer','footer1.xml',False),('rId3','settings','settings.xml',False)]
        self.images={}; self.body=[]
    def relationship(self,kind,target,external=False):
        rid=f'rId{len(self.relationships)+1}'; self.relationships.append((rid,kind,target,external)); return rid
    def inline(self,node,bold=False,color=None,size=None):
        if isinstance(node,str): return run(node,bold,color,size)
        if node.tag=='br': return '<w:r><w:br/></w:r>'
        if node.tag=='a':
            rid=self.relationship('hyperlink',node.attrs.get('href',''),True)
            return f'<w:hyperlink r:id="{rid}">{run(node.text(),bold,color or "254E83",size)}</w:hyperlink>'
        return ''.join(self.inline(child,bold or node.tag in {'strong','b'},color,size) for child in node.children)
    def paragraph(self,node,style=None,cell=False,bold=False,color=None,size=None,keep=False):
        properties=f'<w:pStyle w:val="{style}"/>' if style else ''
        if keep: properties+='<w:keepNext/>'
        properties+=f'<w:spacing w:after="{40 if cell else 150}" w:line="{290 if cell else 340}" w:lineRule="auto"/>'
        return f'<w:p><w:pPr>{properties}</w:pPr>{self.inline(node,bold,color,size)}</w:p>'
    def image(self,node):
        filename=ROOT/node.attrs['src']; name=filename.name
        self.images[name]=filename.read_bytes(); rid=self.relationship('image',f'media/{name}')
        width,height=Image.open(filename).size; cx=PAGE_WIDTH*635; cy=int(cx*height/width)
        return f'''<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/><wp:docPr id="1" name="Architecture" descr="입력 AI 검증 동기화 저장 화면 구조"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="{name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'''
    def table(self,node):
        rows=[]
        for group in node.children:
            if isinstance(group,Node): rows.extend(child for child in group.children if isinstance(child,Node) and child.tag=='tr')
        if not rows: return ''
        count=len([cell for cell in rows[0].children if isinstance(cell,Node)])
        first=next(cell.text() for cell in rows[0].children if isinstance(cell,Node))
        weights=([.12,.55,.33] if first=='주차' else [.23,.45,.32]) if count==3 else [.25]*4 if count==4 else [1/count]*count
        widths=[int(PAGE_WIDTH*weight) for weight in weights]
        output=f'<w:tbl><w:tblPr><w:tblW w:w="{PAGE_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+''.join(f'<w:{side} w:val="single" w:sz="6" w:color="BCC5D3"/>' for side in ['top','left','bottom','right','insideH','insideV'])+'</w:tblBorders><w:tblCellMar><w:top w:w="110" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="110" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+''.join(f'<w:gridCol w:w="{width}"/>' for width in widths)+'</w:tblGrid>'
        for index,row in enumerate(rows):
            header=index==0
            output+='<w:tr><w:trPr><w:cantSplit/>'+('<w:tblHeader/>' if header else '')+'</w:trPr>'
            cells=[cell for cell in row.children if isinstance(cell,Node)]
            for column,cell in enumerate(cells):
                fill=NAVY if header else ('EEF3FA' if index%2==0 else 'FFFFFF')
                output+=f'<w:tc><w:tcPr><w:tcW w:w="{widths[column]}" w:type="dxa"/><w:shd w:fill="{fill}"/><w:vAlign w:val="center"/></w:tcPr>{self.paragraph(cell,cell=True,bold=header,color="FFFFFF" if header else "222A36",size=20,keep=index<len(rows)-1)}</w:tc>'
            output+='</w:tr>'
        return output+'</w:tbl><w:p><w:pPr><w:spacing w:after="100"/></w:pPr></w:p>'
    def convert(self,node):
        if isinstance(node,str): return
        if node.tag in {'h1','h2','h3'}:
            paragraph=self.paragraph(node,{'h1':'Title','h2':'Heading1','h3':'Heading2'}[node.tag])
            if node.text().startswith(('3. 5주간 운영 계획','5. 모델 비교와 선택 계획','4.2 AI 오류에 대한 구체적 대응')): paragraph=paragraph.replace('<w:pPr>','<w:pPr><w:pageBreakBefore/>',1)
            self.body.append(paragraph); return
        if node.tag=='table': self.body.append(self.table(node)); return
        if node.tag=='p':
            images=[child for child in node.children if isinstance(child,Node) and child.tag=='img']
            self.body.extend(self.image(image) for image in images)
            if node.text().strip(): self.body.append(self.paragraph(node))
            return
        if node.tag=='li': self.body.append(self.paragraph(NodeText('• '+node.text()))); return
        for child in node.children: self.convert(child)
    def save(self,filename):
        namespaces='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
        section='<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="400" w:footer="400"/></w:sectPr>'
        document=f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {namespaces}><w:body>'+''.join(self.body)+section+'</w:body></w:document>'
        styles=f'''<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="맑은 고딕"/><w:sz w:val="21"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'''
        for style,size in [('Title',38),('Heading1',28),('Heading2',24)]:
            styles+=f'<w:style w:type="paragraph" w:styleId="{style}"><w:name w:val="{style}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="140"/></w:pPr><w:rPr><w:b/><w:color w:val="{NAVY}"/><w:sz w:val="{size}"/></w:rPr></w:style>'
        styles+='</w:styles>'
        relationships='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        for rid,kind,target,external in self.relationships:
            relationships+=f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/{kind}" Target="{escape(target,quote=True)}"'+(' TargetMode="External"' if external else '')+'/>'
        relationships+='</Relationships>'
        types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
        for name,kind in [('document','document.main'),('styles','styles'),('settings','settings'),('footer1','footer')]: types+=f'<Override PartName="/word/{name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.{kind}+xml"/>'
        types+='</Types>'
        with ZipFile(filename,'w',ZIP_DEFLATED) as archive:
            archive.writestr('[Content_Types].xml',types)
            archive.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
            archive.writestr('word/document.xml',document); archive.writestr('word/styles.xml',styles)
            archive.writestr('word/_rels/document.xml.rels',relationships)
            archive.writestr('word/settings.xml','<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="true"/></w:settings>')
            archive.writestr('word/footer1.xml','<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>DAILY  ·  </w:t></w:r><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>')
            for name,data in self.images.items(): archive.writestr('word/media/'+name,data)


class NodeText(Node):
    def __init__(self,text): super().__init__('p'); self.children=[text]


CSS='''@page { size:A4; margin:18mm 17mm 19mm; } *{box-sizing:border-box} body{font-family:'Malgun Gothic','맑은 고딕',sans-serif;color:#222a36;font-size:13px;line-height:1.85;margin:0} h1{font-size:26px;color:#20295f;margin:0 0 14px;letter-spacing:-.7px} h2{font-size:19px;color:#20295f;margin:27px 0 12px;break-after:avoid} h3{font-size:15px;color:#303c64;margin:21px 0 9px;break-after:avoid} p{margin:0 0 12px;orphans:3;widows:3} h1+p{color:#657184;font-size:11px;margin-bottom:22px} table{break-inside:avoid;border-collapse:collapse;width:100%;table-layout:fixed;margin:15px 0 20px;font-size:11px;line-height:1.75} th,td{border:1px solid #adb8cb;padding:10px 11px;overflow-wrap:anywhere;vertical-align:top} th{background:#20295f;color:white;font-weight:bold;text-align:center} tr:nth-child(even) td{background:#eef3fa} tr{break-inside:avoid} thead{display:table-header-group} img{display:block;max-width:100%;height:auto;margin:12px auto 18px;break-inside:avoid} a{color:#254e83;text-decoration:none} code{font-family:'Malgun Gothic',sans-serif;font-size:.96em;background:#f1f3f7;padding:0 3px} ul,ol{padding-left:24px} li{margin:5px 0}'''


def build(name):
    text=(ROOT/f'{name}.md').read_text(encoding='utf-8-sig')
    body=markdown.markdown(text,extensions=['tables'])
    def heading(match):
        level,title=match.group(1),match.group(2)
        attribute=' class="page-start"' if title.startswith(('3. 5주간 운영 계획','5. 모델 비교와 선택 계획','4.2 AI 오류에 대한 구체적 대응')) else ''
        return f'<h{level}{attribute}>{title}</h{level}>'
    body=re.sub(r'<h([23])>(.*?)</h\1>',heading,body)
    body=re.sub(r'(<table>)(\s*<thead>\s*<tr>\s*<th>주차</th>)',r'\1<colgroup><col style="width:12%"><col style="width:55%"><col style="width:33%"></colgroup>\2',body)
    title=re.search(r'^# (.+)$',text,re.M).group(1)
    (ROOT/f'{name}.html').write_text(f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>{escape(title)}</title><style>{CSS}.page-start{{break-before:page}}</style></head><body>{body}</body></html>',encoding='utf-8')
    tree=Tree(); tree.feed(body)
    document=Docx(); document.convert(tree.root); document.save(ROOT/f'{name}.docx')
    print(f'Built {name}: HTML + DOCX')


if __name__=='__main__':
    architecture()
    for name in ['WEEKLY_PLAN','FINAL_REPORT']: build(name)
