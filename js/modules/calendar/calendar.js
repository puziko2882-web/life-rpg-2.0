const $ = (selector, root = document) => root.querySelector(selector);
const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const parseDate = key => { const [year, month, day] = key.split('-').map(Number); return new Date(year, month - 1, day); };
const dateKey = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const monthLabel = date => date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
const DEFAULT_EVENT_COLOR = '#65d7c5';
const safeEventColor = value => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : DEFAULT_EVENT_COLOR;
const longDate = key => parseDate(key).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

export function initCalendar({ all, put, remove, uid, today, toast }) {
  const root = $('#page-calendar');
  if (!root) return;
  const state = { events: [], month: parseDate(today()), selected: today(), editing: null };
  const form = $('#calendar-form', root);
  const toolbar = $('.calendar-toolbar', root);
  toolbar?.insertAdjacentHTML('afterend', `
    <div class="calendar-month-picker" id="calendar-month-picker" hidden>
      <label class="calendar-picker-field">Месяц
        <select id="calendar-picker-month">
          ${Array.from({ length: 12 }, (_, month) => `<option value="${month}">${new Date(2024, month, 1).toLocaleDateString('ru-RU', { month: 'long' })}</option>`).join('')}
        </select>
      </label>
      <label class="calendar-picker-field">Год
        <select id="calendar-picker-year"></select>
      </label>
      <div class="calendar-picker-action"><button type="button" class="primary-btn" id="calendar-picker-apply">Перейти</button></div>
    </div>`);
  const timeInput = $('#calendar-time', root);
  const timeControl = timeInput?.closest('.calendar-time-control');
  function setCalendarPanelOpen(name, open) {
    const panel = $('#calendar-' + name + '-panel', root);
    const toggle = $('#calendar-' + name + '-toggle', root);
    if (!panel || !toggle) return;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function toggleCalendarPanel(name) {
    const panel = $('#calendar-' + name + '-panel', root);
    if (panel) setCalendarPanelOpen(name, panel.hidden);
  }

  function closeMonthPicker() {
    const picker = $('#calendar-month-picker', root);
    const trigger = $('#calendar-month-label', root);
    if (picker) picker.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
  }

  function openMonthPicker() {
    const picker = $('#calendar-month-picker', root);
    const trigger = $('#calendar-month-label', root);
    const monthSelect = $('#calendar-picker-month', root);
    const yearSelect = $('#calendar-picker-year', root);
    if (!picker || !monthSelect || !yearSelect) return;
    const currentYear = state.month.getFullYear();
    const startYear = Math.min(1970, currentYear - 20);
    const endYear = Math.max(2100, currentYear + 20);
    yearSelect.innerHTML = Array.from({ length: endYear - startYear + 1 }, (_, index) => {
      const year = startYear + index;
      return `<option value="${year}">${year}</option>`;
    }).join('');
    monthSelect.value = String(state.month.getMonth());
    yearSelect.value = String(currentYear);
    picker.hidden = false;
    trigger?.setAttribute('aria-expanded', 'true');
  }

  function applyMonthPicker() {
    const month = Number($('#calendar-picker-month', root)?.value);
    const year = Number($('#calendar-picker-year', root)?.value);
    if (!Number.isInteger(month) || month < 0 || month > 11 || !Number.isInteger(year)) return;
    const currentDay = parseDate(state.selected).getDate();
    const lastDay = new Date(year, month + 1, 0).getDate();
    state.month = new Date(year, month, 1);
    state.selected = dateKey(new Date(year, month, Math.min(currentDay, lastDay)));
    closeMonthPicker();
    resetForm();
    render();
  }

  function syncTimePlaceholder() {
    if (timeControl && timeInput) timeControl.classList.toggle('is-empty', !timeInput.value);
  }
  timeInput?.addEventListener('input', syncTimePlaceholder);
  timeInput?.addEventListener('change', syncTimePlaceholder);

  function recurrenceMatches(event, key) {
    if (key === event.date) return true;
    if (key < event.date) return false;
    const date = parseDate(key);
    const recurrence = event.recurrence || { type: 'none' };
    if (recurrence.type === 'weekly') return date.getDay() === parseDate(event.date).getDay();
    if (recurrence.type === 'monthly-first') return date.getDate() === 1;
    if (recurrence.type === 'monthly-days') return Array.isArray(recurrence.days) && recurrence.days.includes(date.getDate());
    return key === event.date;
  }

  function eventsForDay(key) {
    return state.events.filter(event => recurrenceMatches(event, key)).map(event => ({
      ...event,
      occurrenceDate: key,
      done: event.recurrence && event.recurrence.type !== 'none'
        ? (event.doneDates || []).includes(key)
        : Boolean(event.done)
    })).sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || Number(b.priority === 'high') - Number(a.priority === 'high') || (a.time || '99:99').localeCompare(b.time || '99:99'));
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
      const eventLabels = dayEvents.slice(0, 2).map(event => {
        const words = String(event.title || '').trim().split(/\s+/).filter(Boolean);
        const second = (words[1] || '').toLocaleLowerCase('ru-RU');
        const shortTitle = words.length > 1 && !['с', 'со', 'в', 'во', 'на', 'к', 'ко', 'у', 'от', 'до', 'из', 'за', 'по', 'для'].includes(second)
          ? `${words[0]} ${words[1]}`
          : (words[0] || 'Событие');
        const color = safeEventColor(event.color);
        const red = parseInt(color.slice(1, 3), 16);
        const green = parseInt(color.slice(3, 5), 16);
        const blue = parseInt(color.slice(5, 7), 16);
        const chipStyle = `background-color:rgba(${red},${green},${blue},.18);color:${color};border:1px solid rgba(${red},${green},${blue},.58)`;
        return `<span class="calendar-event-chip${event.done ? ' done' : ''}" style="${chipStyle}" title="${escapeHTML(event.title)}">${event.priority === 'high' ? '<span class="calendar-priority-star" aria-label="Высокий приоритет">★</span>' : ''}${escapeHTML(shortTitle.length > 17 ? shortTitle.slice(0, 16) + '…' : shortTitle)}</span>`;
      }).join('');
      const moreEvents = dayEvents.length > 2 ? `<span class="calendar-day-more">+${dayEvents.length - 2}</span>` : '';
      return `<button type="button" class="${classes}" data-calendar-day="${key}" aria-label="${longDate(key)}, событий: ${dayEvents.length}" aria-pressed="${key === state.selected}"><span class="calendar-day-number">${date.getDate()}</span><span class="calendar-day-events">${eventLabels}${moreEvents}</span></button>`;
    }).join('');
  }

  function renderAgenda() {
    const events = eventsForDay(state.selected);
    $('#calendar-selected-label', root).textContent = longDate(state.selected);
    $('#calendar-event-count', root).textContent = `${events.length} ${events.length === 1 ? 'событие' : events.length < 5 ? 'события' : 'событий'}`;
    $('#calendar-agenda', root).innerHTML = events.length ? events.map(event => `
      <article class="calendar-event ${event.done ? 'done' : ''}">
        <div class="calendar-event-time">${event.time ? escapeHTML(event.time) : 'Весь день'}</div>
        <div><div class="calendar-event-title">${escapeHTML(event.title)}${event.priority === 'high' ? '<span class="calendar-priority-star" aria-label="Высокий приоритет">★</span>' : ''}</div>${event.description ? `<div class="calendar-event-description">${escapeHTML(event.description)}</div>` : ''}</div>
        <div class="calendar-event-actions">
          <button type="button" class="small-btn" data-calendar-toggle="${event.id}" data-occurrence-date="${event.occurrenceDate}">${event.done ? 'Вернуть' : 'Готово'}</button>
          <button type="button" class="small-btn" data-calendar-edit="${event.id}">Изменить</button>
          <button type="button" class="small-btn" data-calendar-delete="${event.id}">Удалить</button>
        </div>
      </article>`).join('') : '<div class="empty-state">На этот день пока ничего не запланировано. Можно оставить его свободным или добавить событие.</div>';
  }

  function renderHomeAgenda() {
    const date = today();
    const dateObject = parseDate(date);
    const dayNode = $('#home-calendar-day-number');
    const weekdayNode = $('#home-calendar-weekday');
    const monthNode = $('#home-calendar-month');
    const eventsNode = $('#home-calendar-events');
    const countNode = $('#home-calendar-count');
    if (!dayNode || !weekdayNode || !eventsNode) return;
    const weekdays = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
    dayNode.textContent = dateObject.getDate();
    weekdayNode.textContent = weekdays[dateObject.getDay()];
    if (monthNode) monthNode.textContent = dateObject.toLocaleDateString('ru-RU', { month: 'long' });
    const events = eventsForDay(date);
    if (countNode) countNode.textContent = `Всего планов: ${events.length}`;
    eventsNode.innerHTML = events.length ? events.map(event => `
      <div class="home-calendar-event${event.done ? ' done' : ''}" style="--home-event-color:${safeEventColor(event.color)}">
        <span class="home-calendar-event-time">${event.time ? escapeHTML(event.time) : 'Весь день'}</span>
        <span class="home-calendar-event-copy">
          <span class="home-calendar-event-title">${escapeHTML(event.title)}${event.priority === 'high' ? '<span class="calendar-priority-star" aria-label="Высокий приоритет">★</span>' : ''}</span>
          ${event.description ? `<span class="home-calendar-event-description">${escapeHTML(event.description)}</span>` : ''}
        </span>
        ${event.done ? '<span class="home-calendar-event-status">Готово</span>' : ''}
      </div>`).join('') : '<p class="home-calendar-empty">На сегодня пока нет запланированных событий.</p>';
  }

  function render() { renderGrid(); renderAgenda(); renderHomeAgenda(); }

  function resetForm() {
    state.editing = null;
    form.reset();
    syncTimePlaceholder();
    form.elements.id.value = '';
    form.elements.date.value = state.selected;
    form.elements.priority.value = 'normal';
    form.elements.repeat.value = 'none';
    form.elements.repeatDays.value = '';
    syncRepeatFields();
    $('#calendar-editor-title', root).textContent = 'Добавить событие';
    form.querySelector('button[type="submit"]').textContent = 'Сохранить событие';
  }

  function openForm(event = null) {
    setCalendarPanelOpen('editor', true);
    state.editing = event?.id || null;
    form.elements.id.value = event?.id || '';
    form.elements.title.value = event?.title || '';
    form.elements.date.value = event?.date || state.selected;
    form.elements.time.value = event?.time || '';
    syncTimePlaceholder();
    form.elements.description.value = event?.description || '';
    form.elements.priority.value = event?.priority === 'high' ? 'high' : 'normal';
    form.elements.repeat.value = event?.recurrence?.type || 'none';
    form.elements.repeatDays.value = (event?.recurrence?.days || []).join(', ');
    syncRepeatFields();
    form.elements.color.value = safeEventColor(event?.color);
    $('#calendar-editor-title', root).textContent = event ? 'Изменить событие' : 'Добавить событие';
    form.querySelector('button[type="submit"]').textContent = event ? 'Сохранить изменения' : 'Сохранить событие';
    $('#calendar-editor-card', root).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    form.elements.title.focus({ preventScroll: true });
  }

  function syncRepeatFields() {
    const repeat = form.elements.repeat?.value || 'none';
    const daysField = $('#calendar-repeat-days-field', root);
    if (daysField) daysField.hidden = repeat !== 'monthly-days';
  }
  form.elements.repeat?.addEventListener('change', syncRepeatFields);

  async function saveEvent(event) {
    event.preventDefault();
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const date = String(data.get('date') || '');
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Проверь название и дату события'); return; }
    const previous = state.events.find(item => item.id === state.editing);
    const repeatType = String(data.get('repeat') || 'none');
    const repeatDays = repeatType === 'monthly-days'
      ? [...new Set(String(data.get('repeatDays') || '').split(/[,;\s]+/).filter(Boolean).map(Number))]
      : [];
    if (repeatType === 'monthly-days' && (!repeatDays.length || repeatDays.some(day => !Number.isInteger(day) || day < 1 || day > 31))) {
      toast('Укажи числа месяца от 1 до 31, например: 5, 6, 7');
      return;
    }
    const recurrence = repeatType === 'monthly-days'
      ? { type: repeatType, days: repeatDays.sort((a, b) => a - b) }
      : { type: ['weekly', 'monthly-first'].includes(repeatType) ? repeatType : 'none' };
    const record = {
      id: state.editing || uid(),
      title,
      date,
      time: String(data.get('time') || ''),
      description: String(data.get('description') || '').trim(),
      priority: data.get('priority') === 'high' ? 'high' : 'normal',
      recurrence,
      doneDates: previous?.doneDates || [],
      color: safeEventColor(data.get('color')),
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
    if (target?.id === 'calendar-agenda-toggle') { toggleCalendarPanel('agenda'); return; }
    if (target?.id === 'calendar-editor-toggle') { toggleCalendarPanel('editor'); return; }
    if (target?.id === 'calendar-month-label') {
      const picker = $('#calendar-month-picker', root);
      if (picker?.hidden) openMonthPicker(); else closeMonthPicker();
      return;
    }
    if (target?.id === 'calendar-picker-apply') { applyMonthPicker(); return; }
    if (!target) return;
    if (target.id === 'calendar-prev' || target.id === 'calendar-next') {
      closeMonthPicker();
      state.month = new Date(state.month.getFullYear(), state.month.getMonth() + (target.id === 'calendar-next' ? 1 : -1), 1);
      renderGrid();
      return;
    }
    if (target.id === 'calendar-today') {
      closeMonthPicker();
      state.selected = today(); state.month = parseDate(today()); resetForm(); render(); return;
    }
    if (target.id === 'calendar-add') { openForm(); $('#calendar-editor-panel', root)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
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
      if (record) {
        const occurrenceDate = target.dataset.occurrenceDate || record.date;
        if (record.recurrence && record.recurrence.type !== 'none') {
          const doneDates = new Set(record.doneDates || []);
          if (doneDates.has(occurrenceDate)) doneDates.delete(occurrenceDate);
          else doneDates.add(occurrenceDate);
          record.doneDates = [...doneDates];
        } else record.done = !record.done;
        await put('calendarEvents', record);
        render();
      }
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

  all('calendarEvents').then(events => { state.events = events; render(); }).catch(error => { console.error('Calendar load failed', error); toast('Не удалось загрузить календарь'); });
  resetForm();
}
