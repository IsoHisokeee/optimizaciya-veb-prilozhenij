// Учебный сценарий без сервера. Имя и почта не записываются.
(() => {
    const el = id => document.getElementById('letter-' + id);
    const form = el('form');
    const submit = form.querySelector('button');
    const key = 'zks.newsletter.v1';
    const result = el('result');
    const name = el('name');
    const email = el('email');
    const agreed = () => el('data').checked && el('mail').checked;

    function validate() {
        name.setCustomValidity(!name.value || /^\p{L}[\p{L}\p{M}]*(?:[ ’'-]\p{L}[\p{L}\p{M}]*)*$/u.test(name.value.trim())
            ? '' : 'Введите имя буквами, например Анна.');
        email.setCustomValidity(!email.value || /^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+\.[^\s@.]{2,}$/u.test(email.value)
            ? '' : 'Укажите полный адрес, например anna@example.org.');
        submit.disabled = !agreed();
    }

    function read() {
        try { return JSON.parse(localStorage.getItem(key)); }
        catch { return null; }
    }

    function show(message = '') {
        const state = read();
        const active = state?.status === 'active';
        const pending = state?.status === 'pending';
        const leaving = location.hash === '#unsubscribe';
        form.hidden = pending || active || leaving;
        el('confirm').hidden = !pending || leaving;
        el('preview').hidden = !active || leaving;
        el('stop').hidden = !pending && !active;
        el('stop').textContent = pending ? 'Отменить подписку' : 'Отписаться';
        el('back').hidden = !leaving;
        result.textContent = message || (leaving
            ? (active || pending ? 'Отключить учебную подписку в этом браузере?' : 'В этом браузере нет подписки.')
            : active ? 'Учебная подписка подтверждена. Первая памятка готова.'
            : pending ? 'Пример письма для подтверждения. Нажмите кнопку, чтобы завершить учебную подписку. На почту ничего не отправлено.' : '');
        validate();
    }

    function save(record) {
        try {
            if (record) localStorage.setItem(key, JSON.stringify(record));
            else localStorage.removeItem(key);
        } catch {
            result.textContent = 'Хранилище браузера недоступно. Изменения не сохранены.';
            return;
        }
        form.reset();
        show(record ? '' : 'Учебная подписка отменена. Запись удалена из браузера.');
        result.focus();
    }

    form.addEventListener('input', validate);
    form.addEventListener('submit', event => {
        event.preventDefault();
        validate();
        if (!agreed() || !form.reportValidity()) return;
        save({status: 'pending', dataConsent: 'v1', mailConsent: 'v1', requestedAt: new Date().toISOString()});
    });
    el('confirm').onclick = () => {
        const state = read();
        if (state?.status === 'pending') save({...state, status: 'active', confirmedAt: new Date().toISOString()});
        else show();
    };
    el('stop').onclick = () => save(null);
    function navigate() {
        show();
        if (location.hash === '#unsubscribe') document.getElementById('newsletter').scrollIntoView();
    }
    window.addEventListener('hashchange', navigate);
    window.addEventListener('pageshow', navigate);
    window.addEventListener('storage', event => { if (event.key === key || !event.key) show(); });
    navigate();
})();
