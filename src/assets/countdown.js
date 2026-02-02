const countdown = document.querySelector("[data-home-countdown]");

if (countdown) {
  const targetIso = countdown.getAttribute("data-home-countdown");
  const targetDate = new Date(targetIso);

  const parts = {
    weeks: countdown.querySelector("[data-home-countdown-weeks]"),
    days: countdown.querySelector("[data-home-countdown-days]"),
    hours: countdown.querySelector("[data-home-countdown-hours]"),
    minutes: countdown.querySelector("[data-home-countdown-minutes]"),
    seconds: countdown.querySelector("[data-home-countdown-seconds]"),
  };

  const pad = (value) => String(value).padStart(2, "0");

  const updateCountdown = () => {
    if (Number.isNaN(targetDate.getTime())) {
      return;
    }

    const now = new Date();
    let diff = targetDate - now;

    if (diff < 0) {
      diff = 0;
    }

    const totalSeconds = Math.floor(diff / 1000);
    const weeks = Math.floor(totalSeconds / (7 * 24 * 60 * 60));
    const days = Math.floor((totalSeconds % (7 * 24 * 60 * 60)) / (24 * 60 * 60));
    const hours = Math.floor((totalSeconds % (24 * 60 * 60)) / (60 * 60));
    const minutes = Math.floor((totalSeconds % (60 * 60)) / 60);
    const seconds = totalSeconds % 60;

    if (parts.weeks) parts.weeks.textContent = String(weeks);
    if (parts.days) parts.days.textContent = String(days);
    if (parts.hours) parts.hours.textContent = pad(hours);
    if (parts.minutes) parts.minutes.textContent = pad(minutes);
    if (parts.seconds) parts.seconds.textContent = pad(seconds);
  };

  updateCountdown();
  setInterval(updateCountdown, 1000);
}

const animToggle = document.querySelector("[data-anim-toggle]");

if (animToggle) {
  const storageKey = "penguicon-animations";

  const setAnimations = (enabled) => {
    document.body.classList.toggle("animations-off", !enabled);
    animToggle.setAttribute("aria-pressed", enabled ? "true" : "false");
  };

  let enabled = false;
  try {
    enabled = localStorage.getItem(storageKey) === "on";
  } catch (error) {
    enabled = false;
  }

  setAnimations(enabled);

  animToggle.addEventListener("click", () => {
    const nowEnabled = !document.body.classList.contains("animations-off");
    const nextEnabled = !nowEnabled;
    setAnimations(nextEnabled);
    try {
      localStorage.setItem(storageKey, nextEnabled ? "on" : "off");
    } catch (error) {
      // Ignore storage errors.
    }
  });
}
