export function createClock() {
  let controlledTime = null;

  return {
    now() {
      return controlledTime
        ? new Date(controlledTime.getTime())
        : new Date();
    },

    set(value) {
      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        throw new TypeError("Invalid clock date.");
      }

      controlledTime = date;
    },

    advance(milliseconds) {
      if (!Number.isFinite(milliseconds)) {
        throw new TypeError("Clock advance must be a finite number.");
      }

      const base = controlledTime ?? new Date();
      controlledTime = new Date(base.getTime() + milliseconds);
    },

    reset() {
      controlledTime = null;
    },
  };
}
