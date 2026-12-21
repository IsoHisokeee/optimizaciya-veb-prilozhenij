document.addEventListener("DOMContentLoaded", function () {
    const storageKey = "zks_reviews";
    const form = document.getElementById("review-form");
    const list = document.getElementById("reviews-list");
    const summary = document.getElementById("reviews-summary");
    const sort = document.getElementById("review-sort");
    const moderation = document.getElementById("review-moderation");
    const queue = document.getElementById("review-queue");
    const status = document.getElementById("review-status");
    const profileAlert = document.getElementById("profile-review-alert");
    const examples = [
        { author: "Анна", rating: 5, text: "Быстро нашла свой дом в каталоге и посмотрела тарифы." },
        { author: "Михаил", rating: 4, text: "Инструкция по подаче заявки понятная. Хотелось бы быстрее находить страницу проверки статуса." }
    ];

    function loadReviews() {
        try {
            const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
            return Array.isArray(saved) ? saved : [];
        } catch {
            return [];
        }
    }

    function saveReviews(reviews) {
        try {
            localStorage.setItem(storageKey, JSON.stringify(reviews));
            return true;
        } catch {
            status.textContent = "Не удалось сохранить изменения в браузере.";
            return false;
        }
    }

    function reviewCard(review, demo = false) {
        const card = document.createElement("article");
        card.className = "contact-card";
        const title = document.createElement("h3");
        title.textContent = review.author + " · " + review.rating + "/5";
        card.append(title);
        if (!demo) {
            const details = document.createElement("p");
            details.textContent = new Date(review.createdAt).toLocaleDateString("ru-RU");
            card.append(details);
        }
        const text = document.createElement("p");
        text.textContent = review.text;
        card.append(text);
        return card;
    }

    function render() {
        const reviews = loadReviews();
        const pending = reviews.filter(review => review.status === "pending");
        if (profileAlert) {
            profileAlert.hidden = !currentUser?.isAdmin || pending.length === 0;
            document.getElementById("profile-review-link").textContent =
                "Отзывы на модерации: " + pending.length;
            return;
        }
        if (!list) return;

        const approved = reviews.filter(review => review.status === "approved");
        approved.sort((a, b) => {
            const byDate = Date.parse(b.createdAt) - Date.parse(a.createdAt);
            return sort?.value === "rating" ? b.rating - a.rating || byDate : byDate;
        });

        const publishedCount = approved.length + examples.length;
        const publishedLabel = "Опубликовано: " + publishedCount;
        if (approved.length) {
            const average = approved.reduce((sum, review) => sum + review.rating, 0) / approved.length;
            summary.textContent = "Средняя оценка пользователей: " + average.toLocaleString("ru-RU", {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1
            }) + "/5 · " + publishedLabel;
        } else {
            summary.textContent = publishedLabel + " · Пока нет пользовательских оценок";
        }

        const cards = (form ? approved : approved.slice(0, 2)).map(review => reviewCard(review));
        cards.push(...examples.map(review => reviewCard(review, true)));
        list.replaceChildren(...cards);

        if (!moderation || !currentUser?.isAdmin) return;
        moderation.hidden = false;
        queue.replaceChildren(...pending.map(review => {
            const card = reviewCard(review);
            for (const [label, nextStatus] of [["Одобрить", "approved"], ["Отклонить", "rejected"]]) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "btn btn-outline btn-sm";
                button.textContent = label;
                button.addEventListener("click", () => {
                    const latest = loadReviews();
                    const item = latest.find(entry => entry.id === review.id && entry.status === "pending");
                    if (!item) {
                        render();
                        return;
                    }
                    item.status = nextStatus;
                    if (saveReviews(latest)) render();
                });
                card.append(button);
            }
            return card;
        }));
        if (!pending.length) queue.textContent = "Нет отзывов на модерации.";
    }

    form?.addEventListener("submit", function (event) {
        event.preventDefault();
        const fields = new FormData(form);
        const author = fields.get("author").trim();
        const rating = Number(fields.get("rating"));
        const text = fields.get("text").trim();
        const house = houses.find(item => String(item.id) === fields.get("houseId"));

        if (!house || !author || author.length > 50 || !text || text.length > 1000 ||
            !Number.isInteger(rating) || rating < 1 || rating > 5) {
            status.textContent = "Проверьте имя, дом, оценку и текст отзыва.";
            return;
        }

        const reviews = loadReviews();
        reviews.push({
            id: crypto.randomUUID(),
            author,
            houseId: house.id,
            rating,
            text,
            createdAt: new Date().toISOString(),
            status: "pending"
        });
        if (saveReviews(reviews)) {
            form.reset();
            status.textContent = "Отзыв сохранён на этом устройстве и ждёт одобрения.";
            render();
        }
    });

    sort?.addEventListener("change", render);
    window.addEventListener("storage", event => {
        if (event.key === storageKey || event.key === null) render();
    });
    render();
    if (moderation && !moderation.hidden && window.location.hash === "#review-moderation") {
        moderation.scrollIntoView();
    }
});
