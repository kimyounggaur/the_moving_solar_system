import changes from '../docs/CHANGELOG.ko.md?raw';

function showChanges() {
  const root = document.getElementById('solar-release-notes');
  if (!root) return;
  const teacher = document.createElement('a');
  teacher.href = './teacher.html';
  teacher.textContent = '교사용 수업 안내 열기 ↗';
  teacher.target = '_blank';
  teacher.rel = 'noopener';
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = '최근 바뀐 점';
  const list = document.createElement('ul');
  for (const line of changes.split(/\r?\n/).filter(row => row.startsWith('- ')).slice(0,5)) {
    const entry = document.createElement('li');
    entry.textContent = line.slice(2);
    list.append(entry);
  }
  details.append(summary, list);
  root.replaceChildren(teacher, details);
}
document.addEventListener('solar:settings-opened', showChanges);
showChanges();
