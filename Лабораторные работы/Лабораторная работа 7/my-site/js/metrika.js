(() => {
    const counterId = 114790564;

    window.trackRepairRequest = function () {
        if (typeof window.ym !== "function") return;

        try {
            window.ym(counterId, "reachGoal", "repair_request");
        } catch {
            // Отсутствие аналитики не мешает сохранению заявки.
        }
    };

    // Код счётчика из Яндекс Метрики. Запись визитов отключена.
    (function(m,e,t,r,i,k,a){
        m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
        m[i].l=1*new Date();
        for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
        k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
    })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=114790564', 'ym');
    window.ym(counterId, "init", {
        ssr: true,
        webvisor: false,
        clickmap: true,
        referrer: document.referrer,
        url: location.href,
        accurateTrackBounce: true,
        trackLinks: true
    });
})();
