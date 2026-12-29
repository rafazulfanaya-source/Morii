/* Mofira 2.0 — unified accessible pickers and interaction polish. */
(() => {
  'use strict';

  const TITLES = {
    flashLesson: ['Pilih pelajaran kartu belajar', 'Tentukan kelompok materi yang ingin ditampilkan pada sesi ini.'],
    quizLesson: ['Pilih materi kuis', 'Atur cakupan materi latihan Kanji.'],
    dokkaiLessonFilter: ['Pilih pelajaran Dokkai', 'Temukan bacaan berdasarkan pelajaran.'],
    dokkaiLevelFilter: ['Pilih tingkat bacaan', 'Atur panjang dan jenis bacaan yang ingin dijelajahi.'],
    dokkaiGenreFilter: ['Pilih genre bacaan', 'Saring perpustakaan berdasarkan tema cerita.'],
    dictionaryLesson: ['Saring pelajaran kamus', 'Tampilkan entri berdasarkan pelajaran yang dipilih.'],
    dailyGoal: ['Target waktu belajar', 'Pilih durasi belajar harian yang realistis.'],
    dailyCardGoal: ['Target kartu harian', 'Pilih jumlah kartu yang ingin ditinjau setiap hari.'],
    mofiraTextScale: ['Ukuran teks aplikasi', 'Sesuaikan ukuran teks agar nyaman dibaca.'],
    mofiraDensity: ['Kepadatan tampilan', 'Atur jarak antarelemen sesuai kenyamananmu.'],
    mofiraDokkaiText: ['Ukuran teks Dokkai', 'Sesuaikan ukuran teks Jepang pada halaman membaca.'],
    mofiraDokkaiLine: ['Jarak baris Dokkai', 'Atur ruang antarbaris agar bacaan lebih nyaman.']
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const selectValueDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const selectedIndexDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  let sequence = 0;
  let openPicker = null;

  function titleFor(select) {
    if (select.id === 'flashLesson') {
      const caption = select.closest('.lesson-select-wrap')?.querySelector('.mofira-picker-caption, :scope > span')?.textContent?.trim().toUpperCase();
      return caption === 'TINGKAT'
        ? ['Pilih tingkat JLPT', 'Pilih Semua atau tingkat N5–N1 untuk sesi kosakata.']
        : ['Pilih Pelajaran Kanji', 'Tentukan pelajaran Kanji yang ingin ditinjau.'];
    }
    if (TITLES[select.id]) return TITLES[select.id];
    const label = select.getAttribute('aria-label') || select.closest('label')?.querySelector('b')?.textContent || select.closest('.setting-row')?.querySelector('.setting-copy b')?.textContent;
    return [label ? `Pilih ${label.toLowerCase()}` : 'Pilih opsi', 'Pilih salah satu opsi yang tersedia.'];
  }

  function optionEntries(select) {
    return [...select.options].map((option, index) => ({
      index,
      value: option.value,
      label: option.textContent.trim().replace(/\s+/g, ' '),
      disabled: option.disabled || option.parentElement?.disabled || false
    }));
  }

  function selectedEntry(select) {
    const option = select.selectedOptions?.[0] || select.options[select.selectedIndex] || select.options[0];
    return option ? { value: option.value, label: option.textContent.trim().replace(/\s+/g, ' ') } : { value: '', label: 'Belum tersedia' };
  }

  function setNativeValue(select, value) {
    if (selectValueDescriptor?.set) selectValueDescriptor.set.call(select, value);
    else select.value = value;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setNativeSelectedIndex(select, index) {
    if (selectedIndexDescriptor?.set) selectedIndexDescriptor.set.call(select, index);
    else select.selectedIndex = index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function pickerHostFor(select) {
    const parent = select.parentElement;
    if (parent?.tagName === 'LABEL') {
      const field = document.createElement('div');
      field.className = `${parent.className || ''} mofira-picker-field`.trim();
      field.setAttribute('data-picker-field', select.id || `picker-${++sequence}`);
      const caption = document.createElement('span');
      caption.className = 'mofira-picker-caption';
      const retained = [...parent.childNodes].filter(node => node !== select);
      for (const node of retained) {
        const value = node.nodeType === Node.TEXT_NODE ? node.textContent.trim() : node.textContent.trim();
        if (!value || value === '⌄' || value === '›') continue;
        if (node.nodeType === Node.TEXT_NODE) caption.append(document.createTextNode(value));
        else caption.append(node);
      }
      if (caption.textContent.trim()) field.append(caption);
      parent.parentNode?.replaceChild(field, parent);
      const host = document.createElement('div');
      host.className = 'mofira-picker-host';
      field.append(host);
      host.append(select);
      return host;
    }

    const host = document.createElement('div');
    host.className = 'mofira-picker-host';
    parent?.insertBefore(host, select);
    host.append(select);
    return host;
  }

  function sync(select) {
    const root = select._mofiraPicker;
    if (!root) return;
    const [heading, description] = titleFor(select);
    const menu = root._mofiraPickerMenu;
    const headingNode = $('.mofira-picker-heading>b', menu);
    const descriptionNode = $('.mofira-picker-heading>small', menu);
    if (headingNode) headingNode.textContent = heading;
    if (descriptionNode) descriptionNode.textContent = description;
    menu?.setAttribute('aria-label', heading);
    const selected = selectedEntry(select);
    const current = $('.mofira-picker-current', root);
    if (current) current.textContent = selected.label;
    const trigger = $('.mofira-picker-trigger', root);
    if (trigger) {
      trigger.disabled = select.disabled || !select.options.length;
      trigger.setAttribute('aria-label', `${titleFor(select)[0]}: ${selected.label}`);
    }
    const options = optionEntries(select);
    const list = $('.mofira-picker-options', root._mofiraPickerMenu || root);
    if (!list) return;
    const signature = options.map(option => `${option.value}\u0000${option.label}\u0000${option.disabled}`).join('\u0001');
    if (signature !== root.dataset.optionsSignature) {
      root.dataset.optionsSignature = signature;
      list.replaceChildren();
      options.forEach(option => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'mofira-picker-option';
        item.setAttribute('role', 'option');
        item.dataset.optionIndex = String(option.index);
        item.disabled = option.disabled;
        const marker = document.createElement('span');
        marker.className = 'mofira-picker-option-mark';
        marker.setAttribute('aria-hidden', 'true');
        marker.textContent = '•';
        const label = document.createElement('span');
        label.className = 'mofira-picker-option-label';
        label.textContent = option.label;
        const check = document.createElement('span');
        check.className = 'mofira-picker-option-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = '✓';
        item.append(marker, label, check);
        item.addEventListener('click', () => {
          if (item.disabled) return;
          setNativeValue(select, option.value);
          sync(select);
          closePicker(false);
          if (typeof window.feedback === 'function') window.feedback('flip');
        });
        list.append(item);
      });
    }
    $$('.mofira-picker-option', list).forEach(item => {
      const option = select.options[Number(item.dataset.optionIndex)];
      const active = !!option && option.value === select.value && option.index === select.selectedIndex;
      item.setAttribute('aria-selected', String(active));
      item.classList.toggle('is-selected', active);
    });
  }

  function closePicker(restoreFocus = false) {
    if (!openPicker) return;
    const { root, trigger, menu } = openPicker;
    menu.hidden = true;
    menu.classList.remove('is-open', 'opens-up');
    trigger.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-open');
    const focusTarget = trigger;
    openPicker = null;
    if (restoreFocus) focusTarget.focus();
  }

  function positionMenu(trigger, menu) {
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 224), window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    menu.style.width = `${width}px`;
    menu.style.left = `${left}px`;
    menu.style.right = 'auto';
    menu.style.maxHeight = `${Math.min(390, Math.floor(window.innerHeight * .58))}px`;
    const estimatedHeight = Math.min(390, optionEntries(trigger._mofiraSelect).length * 45 + 76);
    const roomBelow = window.innerHeight - rect.bottom;
    const opensUp = roomBelow < Math.min(estimatedHeight, 300) + 16 && rect.top > roomBelow;
    menu.classList.toggle('opens-up', opensUp);
    const top = opensUp ? Math.max(12, rect.top - Math.min(estimatedHeight, 390) - 9) : Math.min(window.innerHeight - 70, rect.bottom + 8);
    menu.style.top = `${top}px`;
  }

  function openMenu(select, focusSelected = false) {
    const root = select._mofiraPicker;
    if (!root) return;
    if (openPicker?.root === root) { closePicker(false); return; }
    if (openPicker) closePicker(false);
    sync(select);
    const trigger = $('.mofira-picker-trigger', root);
    const menu = root._mofiraPickerMenu;
    if (!trigger || !menu || trigger.disabled) return;
    menu.hidden = false;
    menu.classList.add('is-open');
    root.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    positionMenu(trigger, menu);
    openPicker = { root, trigger, menu, select };
    if (focusSelected) {
      const active = $('.mofira-picker-option[aria-selected="true"]:not(:disabled)', menu) || $('.mofira-picker-option:not(:disabled)', menu);
      active?.focus({ preventScroll: true });
    }
    if (typeof window.feedback === 'function') window.feedback('tap');
  }

  function enhance(select) {
    if (!(select instanceof HTMLSelectElement) || select.dataset.mofiraPicker === 'ready') return;
    select.dataset.mofiraPicker = 'ready';
    if (!select.id) select.id = `mofiraSelect${++sequence}`;
    const [heading, description] = titleFor(select);
    const host = pickerHostFor(select);
    const root = document.createElement('div');
    root.className = 'mofira-picker';
    root.dataset.for = select.id;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'mofira-picker-trigger';
    trigger.id = `${select.id}PickerTrigger`;
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', `${select.id}PickerMenu`);
    const current = document.createElement('span');
    current.className = 'mofira-picker-current';
    const caret = document.createElement('span');
    caret.className = 'mofira-picker-caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.textContent = '⌄';
    trigger.append(current, caret);
    const menu = document.createElement('div');
    menu.className = 'mofira-picker-menu';
    menu.id = `${select.id}PickerMenu`;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', heading);
    menu.hidden = true;
    const menuHeading = document.createElement('div');
    menuHeading.className = 'mofira-picker-heading';
    const title = document.createElement('b');
    title.textContent = heading;
    const hint = document.createElement('small');
    hint.textContent = description;
    menuHeading.append(title, hint);
    const list = document.createElement('div');
    list.className = 'mofira-picker-options';
    menu.append(menuHeading, list);
    root.append(trigger);
    root._mofiraPickerMenu = menu;
    document.body.append(menu);
    host.append(root);

    select.classList.add('mofira-native-select');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select._mofiraPicker = root;
    trigger._mofiraSelect = select;

    // Preserve programmatic `.value` and `.selectedIndex` writes used by existing app logic.
    if (selectValueDescriptor?.get && selectValueDescriptor?.set) {
      Object.defineProperty(select, 'value', {
        configurable: true,
        enumerable: selectValueDescriptor.enumerable,
        get() { return selectValueDescriptor.get.call(this); },
        set(value) { selectValueDescriptor.set.call(this, value); sync(this); }
      });
    }
    if (selectedIndexDescriptor?.get && selectedIndexDescriptor?.set) {
      Object.defineProperty(select, 'selectedIndex', {
        configurable: true,
        enumerable: selectedIndexDescriptor.enumerable,
        get() { return selectedIndexDescriptor.get.call(this); },
        set(value) { selectedIndexDescriptor.set.call(this, value); sync(this); }
      });
    }

    trigger.addEventListener('click', () => openMenu(select, false));
    trigger.addEventListener('keydown', event => {
      if (['ArrowDown', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openMenu(select, true);
      }
    });
    menu.addEventListener('keydown', event => {
      const available = $$('.mofira-picker-option:not(:disabled)', menu);
      const currentIndex = available.indexOf(document.activeElement);
      let nextIndex = currentIndex;
      if (event.key === 'Escape') { event.preventDefault(); closePicker(true); return; }
      if (event.key === 'Tab') { closePicker(false); return; }
      if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = available.length - 1;
      else if (event.key === 'ArrowDown') nextIndex = Math.min(available.length - 1, Math.max(0, currentIndex + 1));
      else if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex < 0 ? 0 : currentIndex - 1);
      else return;
      event.preventDefault();
      available[nextIndex]?.focus({ preventScroll: true });
    });
    select.addEventListener('change', () => sync(select));
    const observer = new MutationObserver(() => sync(select));
    observer.observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'label', 'value'] });
    select._mofiraPickerObserver = observer;

    // Labels that previously targeted the native select now describe the visible combobox.
    $$(`label[for="${CSS.escape(select.id)}"]`).forEach(label => label.setAttribute('for', trigger.id));
    sync(select);
  }

  document.addEventListener('click', event => {
    if (!openPicker) return;
    if (openPicker.root.contains(event.target) || openPicker.menu.contains(event.target)) return;
    closePicker(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && openPicker) closePicker(true);
  });
  window.addEventListener('resize', () => { if (openPicker) positionMenu(openPicker.trigger, openPicker.menu); }, { passive: true });
  window.addEventListener('scroll', () => { if (openPicker) closePicker(false); }, { passive: true, capture: true });

  function refreshAll() {
    $$('select').forEach(enhance);
    $$('select[data-mofira-picker="ready"]').forEach(sync);
  }
  window.mofiraRefreshPickers = refreshAll;
  refreshAll();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refreshAll, { once: true });
  const dynamicSelectObserver = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches?.('select')) enhance(node);
      node.querySelectorAll?.('select').forEach(enhance);
    }
  });
  dynamicSelectObserver.observe(document.body, { childList: true, subtree: true });

  // The existing feedback engine supplies the same soft tap tone and optional haptic response.
  // Use its public behavior; no second audio context or background sound loop is created here.
  document.documentElement.classList.add('mofira-ui-polish-ready');
})();
