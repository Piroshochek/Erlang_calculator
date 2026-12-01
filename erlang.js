
(function () {
  "use strict";

  const LIMITS = Object.freeze({
    vMin: 1,
    vMax: 10000,
    aMin: 0,
    aMax: 1000000,
    pMin: 0,
    pMax: 1,
    mMin: 0,
    tolerance: 1e-10,
    maxIterations: 100
  });

  function requireNumber(value, name) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error("Параметр " + name + " должен быть конечным числом.");
    }
  }

  function checkV(v) {
    requireNumber(v, "v");
    if (!Number.isInteger(v) || v < LIMITS.vMin || v > LIMITS.vMax) {
      throw new Error("Число каналов v должно быть целым от 1 до 10000.");
    }
  }

  function checkA(a) {
    requireNumber(a, "a");
    if (a < LIMITS.aMin || a > LIMITS.aMax) {
      throw new Error("Нагрузка a должна находиться в диапазоне от 0 до 1000000 Эрл.");
    }
  }

  function checkP(p) {
    requireNumber(p, "p");
    if (!(p > 0 && p < 1)) {
      throw new Error("Доля потерь p должна быть строго больше 0 и меньше 1.");
    }
  }

  function checkM(m) {
    requireNumber(m, "m");
    if (m < 0) {
      throw new Error("Среднее число занятых каналов m не может быть отрицательным.");
    }
  }


  function rawMetrics(v, a) {
    if (a === 0) return { v: v, a: a, p: 0, m: 0, iterations: 0 };
    let p = 1;
    let beforeLast = 1;
    for (let r = 1; r <= v; r += 1) {
      beforeLast = p;
      p = (a * p) / (r + a * p);
    }

    const m = (a * v) / (v + a * beforeLast);
    return { v: v, a: a, p: p, m: m, iterations: v };
  }

  function metrics(v, a) {
    checkV(v);
    checkA(a);
    return rawMetrics(v, a);
  }

  function erlangB(v, a) {
    return metrics(v, a).p;
  }

  function findChannelsCore(a, pTarget) {
    let p = 1;
    let previous = null;
    for (let v = 1; v <= LIMITS.vMax; v += 1) {
      const denominator = v + a * p;
      const m = (a * v) / denominator;
      p = (a * p) / denominator;
      if (p < pTarget) {
        return { v: v, a: a, p: p, m: m, iterations: v, previous: previous };
      }
      previous = { v: v, p: p, m: m };
    }
    throw new Error("Для заданных условий требуется более 10000 каналов. Решение вне учебного диапазона.");
  }

  function findChannels(a, pTarget) {
    checkA(a);
    checkP(pTarget);
    return findChannelsCore(a, pTarget);
  }

  // Оба показателя, p и m, возрастают по a. Поэтому алгоритм один.
  function bisectLoad(v, target, key) {
    if (key === "m" && target === 0) {
      return Object.assign(rawMetrics(v, 0), {
        iterations: 0, residual: 0, bracket: [0, 0], expansions: 0
      });
    }
    let lo = 0;
    let hi = Math.min(LIMITS.aMax, Math.max(1, v));
    let high = rawMetrics(v, hi);
    let expansions = 0;
    while (high[key] < target && hi < LIMITS.aMax) {
      lo = hi;
      hi = Math.min(LIMITS.aMax, hi * 2);
      high = rawMetrics(v, hi);
      expansions += 1;
    }
    if (high[key] < target) {
      throw new Error("Решение требует нагрузки a больше 1000000 Эрл и выходит за учебный диапазон.");
    }
    if (high[key] === target) {
      return Object.assign(high, {
        iterations: 0, residual: 0, bracket: [hi, hi], expansions: expansions
      });
    }
    for (let iteration = 1; iteration <= LIMITS.maxIterations; iteration += 1) {
      const mid = lo + (hi - lo) / 2;
      const current = rawMetrics(v, mid);
      if (current[key] < target) lo = mid;
      else hi = mid;
      const a = lo + (hi - lo) / 2;
      if (hi - lo <= LIMITS.tolerance * Math.max(1, Math.abs(a))) {
        const result = rawMetrics(v, a);
        const residual = Math.abs(result[key] - target);
        const scale = Math.abs(target);
        const allowed = LIMITS.tolerance * scale + 16 * Number.EPSILON * scale;
        if (residual <= allowed) {
          return Object.assign(result, {
            iterations: iteration, residual: residual, bracket: [lo, hi], expansions: expansions
          });
        }
      }
    }
    throw new Error("Не удалось достичь требуемой точности делением пополам за 100 итераций.");
  }

  function numberText(value) {
    return Number(value.toPrecision(11)).toString().replace(".", ",");
  }

  function comparisonText(value, target, sign) {
    let valueText = numberText(value);
    let targetText = numberText(target);
    if (valueText === targetText) {
      valueText = value.toString().replace(".", ",");
      targetText = target.toString().replace(".", ",");
    }
    return valueText + sign + targetText;
  }

  function channelSteps(result, pTarget) {
    const steps = [
      "Последовательно рассчитываем B(r,a), начиная с B(0,a)=1.",
      "При v=" + result.v + ": p=" + comparisonText(result.p, pTarget, " < ") +
        ". Строгая норма выполнена."
    ];
    if (result.previous) {
      steps.push("При v=" + result.previous.v + ": p=" +
        comparisonText(result.previous.p, pTarget, " ≥ ") +
        ". Предыдущее число каналов недостаточно.");
    } else {
      steps.push("v=1 — минимальное разрешённое число каналов; нулевой ресурс не рассматривается.");
    }
    steps.push("Фактическая средняя занятость пересчитана: m=" + numberText(result.m) + ".");
    return steps;
  }

  function solveTask(taskNumber, inputs) {
    if (!Number.isInteger(taskNumber) || taskNumber < 1 || taskNumber > 6) {
      throw new Error("Выберите номер задачи от 1 до 6.");
    }
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) {
      throw new Error("Передайте объект с двумя известными параметрами.");
    }
    let known;
    let result;
    let target = {};
    let method;
    let steps;

    if (taskNumber === 1) {
      checkA(inputs.a);
      checkV(inputs.v);
      known = { a: inputs.a, v: inputs.v };
      result = rawMetrics(known.v, known.a);
      method = "Рекурсия Эрланга B";
      steps = [
        "Вычисляем B(v,a) рекурсией B(0,a)=1; B(r,a)=a·B(r−1,a)/(r+a·B(r−1,a)).",
        "Среднюю занятость вычисляем устойчиво: m=a·v/(v+a·B(v−1,a)), что равно a(1−p)."
      ];
    } else if (taskNumber === 2) {
      checkA(inputs.a);
      checkP(inputs.p);
      known = { a: inputs.a, p: inputs.p };
      target = { p: known.p };
      result = findChannelsCore(known.a, target.p);
      method = "Рекурсия по числу каналов";
      steps = channelSteps(result, target.p);
    } else if (taskNumber === 3) {
      checkA(inputs.a);
      checkM(inputs.m);
      known = { a: inputs.a, m: inputs.m };
      if (known.a === 0 && known.m === 0) {
        target = { m: 0 };
        result = findChannelsCore(0, 1);
        method = "Нулевая нагрузка";
        steps = [
          "При a=m=0 норма 1−m/a не определяется: деление 0/0 не выполняем.",
          "Принимаем минимальное разрешённое v=1. Фактические p=0 и m=0."
        ];
      } else {
        if (known.m >= known.a) {
          throw new Error("В задаче 3 требуется 0 ≤ m < a. При m=a>0 нулевая норма потерь недостижима конечным числом каналов.");
        }
        // Математически это 1-m/a; разность до деления сохраняет точность.
        const pTarget = (known.a - known.m) / known.a;
        target = { p: pTarget, m: known.m };
        result = findChannelsCore(known.a, pTarget);
        method = "Преобразование m в норму потерь и рекурсия";
        steps = ["Находим норму pTarget=1−m/a=" + numberText(pTarget) + "."]
          .concat(channelSteps(result, pTarget));
        steps.push("После целочисленного подбора фактическое m превышает заданную цель; точное совпадение не требуется.");
      }
    } else if (taskNumber === 4) {
      checkV(inputs.v);
      checkM(inputs.m);
      known = { v: inputs.v, m: inputs.m };
      if (known.m >= known.v) {
        throw new Error("В задаче 4 требуется m < v. Значение m=v достигается лишь при бесконечной нагрузке.");
      }
      target = { m: known.m };
      result = bisectLoad(known.v, known.m, "m");
      method = "Деление пополам по средней занятости";
      steps = [
        "Решаем уравнение M(v,a)=m, где M(v,a)=a(1−B(v,a)).",
        "Верхняя граница увеличивалась вдвое " + result.expansions + " раз.",
        "Для ненулевой цели контролируем относительную невязку |M(v,a)−m|/|m| и ширину интервала a.",
        "После нахождения a заново вычисляем фактические p и m."
      ];
    } else if (taskNumber === 5) {
      checkV(inputs.v);
      checkP(inputs.p);
      known = { v: inputs.v, p: inputs.p };
      target = { p: known.p };
      result = bisectLoad(known.v, known.p, "p");
      method = "Деление пополам по доле потерь";
      steps = [
        "Решаем уравнение B(v,a)=p; при фиксированном v функция возрастает по a.",
        "Верхняя граница увеличивалась вдвое " + result.expansions + " раз.",
        "Контролируем относительную невязку |B(v,a)−p|/p и ширину интервала a.",
        "После нахождения a заново вычисляем фактические p и m."
      ];
    } else {
      checkP(inputs.p);
      checkM(inputs.m);
      known = { p: inputs.p, m: inputs.m };
      target = { p: known.p, m: known.m };
      const a = known.m / (1 - known.p);
      if (!Number.isFinite(a) || a > LIMITS.aMax) {
        throw new Error("Рассчитанная нагрузка a=m/(1−p) превышает 1000000 Эрл. Решение вне учебного диапазона.");
      }
      result = findChannelsCore(a, known.p);
      method = "Баланс нагрузки и рекурсия по числу каналов";
      steps = ["По заданным целям получаем a=m/(1−p)=" + numberText(a) + " Эрл."]
        .concat(channelSteps(result, known.p));
      steps.push("Заданные p и m сохранены отдельно от фактических показателей найденной системы.");
    }
    if (result.a === 0) {
      steps.push("Нагрузка равна нулю: вызовы отсутствуют, p=0 и m=0.");
    } else if (result.p === 0) {
      steps.push("Вероятность потерь меньше машинного диапазона Number и отображается как 0.");
    }
    return {
      task: taskNumber,
      inputs: known,
      a: result.a,
      v: result.v,
      p: result.p,
      m: result.m,
      method: method,
      iterations: result.iterations,
      target: target,
      previous: result.previous || null,
      residual: result.residual === undefined ? null : result.residual,
      bracket: result.bracket || null,
      steps: steps
    };
  }

  const api = Object.freeze({ LIMITS: LIMITS, erlangB: erlangB, metrics: metrics,
    findChannels: findChannels, solveTask: solveTask });
  globalThis.Erlang = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}());
