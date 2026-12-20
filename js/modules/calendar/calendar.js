const $ = (selector, root = document) => root.querySelector(selector);
const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const parseDate = key => { const [year, month, day] = key.split('-').map(Number); return new Date(year, month - 1, day); };
const dateKey = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const monthLabel = date => date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
const longDate = key => parseDate(key).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

export function initCalendar({ all, put, remove, uid, today, toast }) {
  const root = $('#page-calendar');
  if (!root) return;
  const state = { events: [], month: parseDate(today()), selected: today(), editing: null };
  const form = $('#calendar-form', root);

  function eventsForDay(key) {
    return state.events.filter(event => event.date === key).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  }

  function renderGrid() {
    const year = state.month.getFullYear();
    const month = state.month.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
    $('#calendar-month-label', root).textContent = monthLabel(state.month);
    $('#calendar-grid', root).innerHTML = Array.from({ length: cells }, (_, index) => {
      const dayNumber = index - offset + 1;
      const date = new Date(year, month, dayNumber);
      const key = dateKey(date);
      const inMonth = dayNumber >= 1 && dayNumber <= daysInMonth;
      const dayEvents = eventsForDay(key);
      const classes = ['calendar-day', inMonth ? '' : 'outside', key === state.selected ? 'selected' : '', key === today() ? 'today' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${classes}" data-calendar-day="${key}" aria-label="${longDate(key)}, событий: ${dayEvents.length}" aria-pressed="${key === state.selected}"><span class="calendar-day-number">${date.getDate()}</span><span class="calendar-day-dots">${dayEvents.slice(0, 4).map(() => '<i></i>').join('')}</span>${dayEvents.length ? `<span class="calendar-day-count">${dayEvents.length} ${dayEvents.length === 1 ? 'событие' : dayEvents.length < 5 ? 'события' : 'событий'}</span>` : ''}</button>`;
    }).join('');
  }

  function renderAgenda() {
    const events = eventsForDay(state.selected);
    $('#calendar-selected-label', root).textContent = longDate(state.selected);
    $('#calendar-event-count', root).textContent = `${events.length} ${events.length === 1 ? 'событие' : events.length < 5 ? 'события' : 'событий'}`;
    $('#calendar-agenda', root).innerHTML = events.length ? events.map(event => `
      <article class="calendar-event ${event.done ? 'done' : ''}">
        <div class="calendar-event-time">${event.time ? escapeHTML(event.time) : 'Весь день'}</div>
        <div><div class="calendar-event-title">${escapeHTML(event.title)}</div>${event.description ? `<div class="calendar-event-description">${escapeHTML(event.description)}</div>` : ''}</div>
        <div class="calendar-event-actions">
          <button type="button" class="small-btn" data-calendar-toggle="${event.id}">${event.done ? 'Вернуть' : 'Готово'}</button>
          <button type="button" class="small-btn" data-calendar-edit="${event.id}">Изменить</button>
          <button type="button" class="small-btn" data-calendar-delete="${event.id}">Удалить</button>
        </div>
      </article>`).join('') : '<div class="empty-state">На этот день пока ничего не запланировано. Можно оставить его свободным или добавить событие.</div>';
  }

  function render() { renderGrid(); renderAgenda(); }

  function resetForm() {
    state.editing = null;
    form.reset();
    form.elements.id.value = '';
    form.elements.date.value = state.selected;
    $('#calendar-editor-title', root).textContent = 'Добавить событие';
    form.querySelector('button[type="submit"]').textContent = 'Сохранить событие';
  }

  function openForm(event = null) {
    state.editing = event?.id || null;
    form.elements.id.value = event?.id || '';
    form.elements.title.value = event?.title || '';
    form.elements.date.value = event?.date || state.selected;
    form.elements.time.value = event?.time || '';
    form.elements.description.value = event?.description || '';
    $('#calendar-editor-title', root).textContent = event ? 'Изменить событие' : 'Добавить событие';
    form.querySelector('button[type="submit"]').textContent = event ? 'Сохранить изменения' : 'Сохранить событие';
    $('#calendar-editor-card', root).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    form.elements.title.focus({ preventScroll: true });
  }

  async function saveEvent(event) {
    event.preventDefault();
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const date = String(data.get('date') || '');
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Проверь название и дату события'); return; }
    const previous = state.events.find(item => item.id === state.editing);
    const record = {
      id: state.editing || uid(),
      title,
      date,
      time: String(data.get('time') || ''),
      description: String(data.get('description') || '').trim(),
      done: previous?.done || false,
      created: previous?.created || today(),
      updated: today()
    };
    await put('calendarEvents', record);
    if (previous) state.events = state.events.map(item => item.id === record.id ? record : item);
    else state.events.push(record);
    state.selected = date;
    state.month = parseDate(date);
    resetForm();
    render();
    toast(previous ? 'Событие обновлено' : 'Событие добавлено в календарь');
  }

  root.addEventListener('click', async event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.id === 'calendar-prev' || target.id === 'calendar-next') {
      state.month = new Date(state.month.getFullYear(), state.month.getMonth() + (target.id === 'calendar-next' ? 1 : -1), 1);
      renderGrid();
      return;
    }
    if (target.id === 'calendar-today') {
      state.selected = today(); state.month = parseDate(today()); resetForm(); render(); return;
    }
    if (target.id === 'calendar-add') { openForm(); return; }
    if (target.id === 'calendar-cancel') { resetForm(); return; }
    if (target.dataset.calendarDay) {
      state.selected = target.dataset.calendarDay;
      if (parseDate(state.selected).getMonth() !== state.month.getMonth()) state.month = parseDate(state.selected);
      resetForm(); render(); return;
    }
    if (target.dataset.calendarEdit) {
      const record = state.events.find(item => item.id === target.dataset.calendarEdit);
      if (record) openForm(record);
      return;
    }
    if (target.dataset.calendarToggle) {
      const record = state.events.find(item => item.id === target.dataset.calendarToggle);
      if (record) { record.done = !record.done; await put('calendarEvents', record); render(); }
      return;
    }
    if (target.dataset.calendarDelete) {
      const record = state.events.find(item => item.id === target.dataset.calendarDelete);
      if (record && confirm(`Удалить событие «${record.title}»?`)) {
        await remove('calendarEvents', record.id);
        state.events = state.events.filter(item => item.id !== record.id);
        render();
        toast('Событие удалено');
      }
    }
  });

  form.addEventListener('submit', saveEvent);
  $('#calendar-cancel', root).addEventListener('click', resetForm);
  $('#calendar-add', root).addEventListener('click', () => openForm());
  $('#calendar-prev', root).addEventListener('click', () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1); renderGrid(); });
  $('#calendar-next', root).addEventListener('click', () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1); renderGrid(); });
  $('#calendar-today', root).addEventListener('click', () => { state.selected = today(); state.month = parseDate(today()); resetForm(); render(); });

  all('calendarEvents').then(events => { state.events = events; render(); }).catch(error => { console.error('Calendar load failed', error); toast('Не удалось загрузить календарь'); });
  resetForm();
}
