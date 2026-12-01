// Preserve bookmarks from the original single-page layout.
if (location.pathname === '/' || location.pathname === '/index.html') {
  const oldSections = new Map([['#people','/people.html'], ['#publications','/publications.html'], ['#news','/news.html']]);
  const followOldSection = () => {
    const page = oldSections.get(location.hash);
    if (page) location.replace(page + location.search);
  };
  followOldSection();
  window.addEventListener('hashchange', followOldSection);
}

// Published Website tab only.
window.DSDL_CONTENT_CSV = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ60lZIlczCIoS2cLNm_ULw2pV9pH0UFEGmudKbrbGUtmhTHne7nna78MDI_g0o2mfBzu3lefZvPjKJ/pub?gid=1546933128&single=true&output=csv';

const filters = document.querySelector('.filters');
const buttons = filters ? [...filters.querySelectorAll('button')] : [];
const pubs = document.querySelector('#pubs');
let activeFilter = 'all';
function applyFilter(announce = false) {
  if (!pubs) return;
  const entries = [...pubs.querySelectorAll('article')];
  entries.forEach(p => p.hidden = activeFilter === 'all' ? p.dataset.field === 'kci' : p.dataset.field !== activeFilter);
  const n=entries.filter(p => !p.hidden).length;
  document.querySelector('#filter-status').textContent = `${n} ${n === 1 ? 'publication' : 'publications'}`;
  if (announce) pubs.scrollTop=0;
}
if (filters) { filters.hidden = false; applyFilter(); }
buttons.forEach(button => button.addEventListener('click', () => {
  activeFilter = button.dataset.filter;
  buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  applyFilter(true);
}));

function parseCsv(csv) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i=0; i<csv.length; i++) {
    const c=csv[i];
    if (c === '"') {
      if (quoted && csv[i+1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === ',') {
      row.push(cell); cell = '';
    } else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && csv[i+1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('CSV has an unclosed quote');
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function element(tag, value, cls) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (cls) el.className = cls;
  return el;
}
function applyWebsiteContent(csv) {
  const [headers, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ''));
  const expected = ['Section','Key','Text','Detail','URL','Year','Category'];
  if (!headers || expected.some((h,i)=>h!==headers[i]) || rows.length < 1) return;
  const tags = { health:'Healthcare', env:'Environment', etc:'ETC', kci:'KCI' };
  const usePublicationCatalog = rows.some(r => r[0] === 'Settings' && r[1] === 'publications_v2' && r[2] === 'yes');
  const useKciCatalog = rows.some(r => r[0] === 'Settings' && r[1] === 'publications_kci_v1' && r[2] === 'yes');
  const patentList = document.querySelector('#patent-list');
  const copies = new Map();
  document.querySelectorAll('[data-copy]').forEach(n => {
    const nodes = copies.get(n.dataset.copy) || [];
    copies.set(n.dataset.copy, [...nodes, n]);
  });
  const publications=[], patents=[], news=[], students=[];
  const studentRoster = document.querySelector('#student-roster');
  const studentKeys = new Set();
  let studentRowsExist = false;
  let studentRole = 'Undergraduate Researcher';
  const emailNodes = [...document.querySelectorAll('[data-email], [data-email-ref]')];
  for (const row of rows.slice(0,500)) {
    const [section,key,text,detail,rawUrl,year,rawCategory,rawGroup] = Array.from({length:8},(_,i)=>(row[i]||'').trim());
    const category = rawGroup.toLowerCase() === 'kci' ? 'kci' : rawCategory === 'public' ? 'health' : rawCategory.toLowerCase();
    if (section === 'Students') {
      studentRowsExist = true;
      if (studentRoster && text && key && !studentKeys.has(key)) {
        studentKeys.add(key);
        const group = rawGroup.toLowerCase();
        students.push({korean:text, english:detail, area:rawCategory, group:['phd','masters'].includes(group) ? group : 'undergraduate'});
      }
      continue;
    }
    if (!text) continue;
    for (const node of copies.get(key) || []) node.textContent = text;
    if (section === 'People' && key === 'student_role') { studentRole = text; studentRowsExist = true; }
    if (section === 'Faculty' && /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(text)) {
      for (const node of emailNodes) {
        if (node.dataset.email === key || node.dataset.emailRef === key) {
          const subject = node.dataset.emailSubject;
          node.href = 'mailto:' + text + (subject ? '?subject=' + encodeURIComponent(subject) : '');
          if (node.dataset.email) node.textContent = text;
        }
      }
    }
    const url = httpsUrl(rawUrl);
    if (pubs && section === 'Publications' && Object.hasOwn(tags,category) && /^\d{4}$/.test(year)) {
      const a=element(url?'a':'span',text);
      if(url) a.href=url;
      const h=element('h3'); h.append(a);
      const label=element('div'); label.append(h,element('p',detail));
      const item=element('article'); item.dataset.field=category; item.dataset.year=year;
      item.append(element('span',year,'year'),label,element('span',tags[category],'tag'));
      publications.push(item);
    } else if (patentList && section === 'Patents' && /^\d{4}$/.test(year)) {
      const name = element(url ? 'a' : 'span', text);
      if (url) name.href = url;
      if (/[가-힣]/.test(text)) name.lang = 'ko';
      const heading = element('h3');
      heading.append(name);
      const label = element('div');
      label.append(heading);
      if (detail) label.append(element('p', detail));
      const item = element('article');
      item.dataset.year = year;
      item.append(element('span',year,'year'),label);
      if (rawCategory) item.append(element('span',rawCategory,'tag'));
      patents.push(item);
    } else if (section === 'News') {
      const li=element('li');
      if(url) { const a=element('a',text); a.href=url; li.append(a); }
      else li.textContent=text;
      if (detail) li.append(element("p",detail));
      news.push(li);
    }
  }
  if (pubs && usePublicationCatalog && useKciCatalog) {
    publications.sort((a,b)=>Number(b.dataset.year)-Number(a.dataset.year));
    pubs.replaceChildren(...publications);
  }
  if (patentList && useKciCatalog) {
    patents.sort((a,b)=>Number(b.dataset.year)-Number(a.dataset.year));
    patentList.replaceChildren(...(patents.length ? patents : [element('p', 'No patent records listed.')]));
    document.documentElement.dataset.patentSource = 'google-sheets';
  }
  const newsList = document.querySelector('#news-list');
  if (newsList && news.length) newsList.replaceChildren(...news);
  if (studentRoster && studentRowsExist) {
    const researcherGroups = [
      ['phd','PhD Students','PhD Student'],
      ['masters','Master’s Students','Master’s Student'],
      ['undergraduate','Undergraduate Researchers',studentRole]
    ];
    const nonempty = [];
    for (const [key,label,role] of researcherGroups) {
      const members = students.filter(student => student.group === key);
      if (!members.length) continue;
      const section = element('section',null,'researcher-group');
      section.dataset.group = key;
      const title = element('h3',label);
      title.id = 'group-' + key;
      section.setAttribute('aria-labelledby',title.id);
      const roster = element('div',null,'roster');
      for (const student of members) {
        const article = element('article');
        const heading = element('h4');
        const korean = element('span',student.korean,'name-ko');
        korean.lang = 'ko';
        heading.append(korean);
        if (student.english) {
          const english = element('span',student.english,'name-en');
          english.lang = 'en';
          heading.append(document.createTextNode(' '),english);
        }
        article.append(heading,element('p',role));
        if (student.area) {
          const area = element('p',null,'student-area');
          area.append(element('strong','Research Area: '),document.createTextNode(student.area));
          article.append(area);
        }
        roster.append(article);
      }
      section.append(title,roster);
      nonempty.push(section);
    }
    studentRoster.replaceChildren(...nonempty);
    document.documentElement.dataset.studentSource = 'google-sheets';
  }
  applyFilter();
  document.documentElement.dataset.contentSource = 'google-sheets';
  if (pubs && usePublicationCatalog && useKciCatalog) document.documentElement.dataset.publicationSource = 'google-sheets';
}
async function loadWebsiteContent(url) {
  const address = httpsUrl(url);
  if (!address || new URL(address).hostname !== 'docs.google.com') return;
  try {
    const response = await fetch(address, {credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(7500)});
    if (response.ok) applyWebsiteContent(await response.text());
  } catch { /* Keep the built-in content when the feed is unavailable. */ }
}
if (window.DSDL_CONTENT_CSV) loadWebsiteContent(window.DSDL_CONTENT_CSV);
