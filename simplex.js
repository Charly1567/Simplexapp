/**
 * simplex.js
 * Motor matemático de programación lineal utilizando el Método Simplex de Dos Fases.
 * Soporta restricciones <=, >=, = y objetivos de Maximización y Minimización.
 * Genera un historial completo de iteraciones detallado en español.
 */

class SimplexSolver {
  constructor() {
    this.EPSILON = 1e-9;
  }

  /**
   * Resuelve un problema de programación lineal.
   * @param {string} goal - 'max' o 'min'
   * @param {number[]} c - Coeficientes de la función objetivo original (de tamaño numVars)
   * @param {Object[]} constraints - Array de restricciones:
   *   Cada una: { coefficients: number[], relation: '<='|'>='|'=', rhs: number }
   */
  solve(goal, c, constraints) {
    const numVars = c.length;
    const numConstraints = constraints.length;

    // Clonamos los datos para no modificar los originales
    let originalC = [...c];
    if (goal === 'min') {
      // Para minimizar, convertimos el objetivo a maximizar -Z
      originalC = originalC.map(x => -x);
    }

    // 1. Identificar tipos de restricciones y definir variables
    // Nombre de variables:
    // x1, x2... para variables de decisión
    // s1, s2... para variables de holgura (slack) de restricciones <=
    // e1, e2... para variables de exceso (surplus) de restricciones >=
    // a1, a2... para variables artificiales de restricciones >= y =

    const varNames = [];
    for (let i = 1; i <= numVars; i++) varNames.push(`x${i}`);

    const slackVars = [];
    const surplusVars = [];
    const artificialVars = [];

    // Mapeos para saber qué variable se agregó a cada restricción
    const constraintSlackIndex = [];
    const constraintSurplusIndex = [];
    const constraintArtificialIndex = [];

    for (let i = 0; i < numConstraints; i++) {
      const rel = constraints[i].relation;
      if (rel === '<=') {
        const sName = `s${slackVars.length + 1}`;
        slackVars.push(sName);
        constraintSlackIndex.push(varNames.length);
        varNames.push(sName);
        constraintSurplusIndex.push(-1);
        constraintArtificialIndex.push(-1);
      } else if (rel === '>=') {
        const eName = `e${surplusVars.length + 1}`;
        surplusVars.push(eName);
        constraintSurplusIndex.push(varNames.length);
        varNames.push(eName);

        const aName = `a${artificialVars.length + 1}`;
        artificialVars.push(aName);
        constraintArtificialIndex.push(varNames.length);
        varNames.push(aName);

        constraintSlackIndex.push(-1);
      } else { // '='
        const aName = `a${artificialVars.length + 1}`;
        artificialVars.push(aName);
        constraintArtificialIndex.push(varNames.length);
        varNames.push(aName);

        constraintSlackIndex.push(-1);
        constraintSurplusIndex.push(-1);
      }
    }

    const totalVars = varNames.length;
    const hasArtificial = artificialVars.length > 0;

    // Inicializamos la lista de iteraciones para mostrar el paso a paso
    const iterations = [];

    // --- FASE 1 (Si hay variables artificiales) ---
    let currentTableau = [];
    let colHeaders = [...varNames, 'RHS'];
    let rowHeaders = [];
    let basis = []; // Índices de variables básicas en cada fila de restricción

    // Determinar la base inicial
    for (let i = 0; i < numConstraints; i++) {
      if (constraintArtificialIndex[i] !== -1) {
        basis.push(constraintArtificialIndex[i]);
        rowHeaders.push(varNames[constraintArtificialIndex[i]]);
      } else if (constraintSlackIndex[i] !== -1) {
        basis.push(constraintSlackIndex[i]);
        rowHeaders.push(varNames[constraintSlackIndex[i]]);
      }
    }

    let isFeasible = true;
    let finalTableauPhase2 = null;
    let finalBasisPhase2 = null;

    if (hasArtificial) {
      // En la Fase 1, queremos maximizar W = - (a1 + a2 + ...)
      // Fila W: Coeficiente de ai es -1, otros son 0. En la última columna (RHS) es 0.
      const wRow = new Array(totalVars + 1).fill(0);
      for (let j = 0; j < totalVars; j++) {
        if (varNames[j].startsWith('a')) {
          wRow[j] = -1;
        }
      }

      // Filas de restricciones
      const rows = [];
      for (let i = 0; i < numConstraints; i++) {
        const row = new Array(totalVars + 1).fill(0);
        // Coeficientes de variables de decisión
        for (let j = 0; j < numVars; j++) {
          row[j] = constraints[i].coefficients[j];
        }
        // Holgura
        if (constraintSlackIndex[i] !== -1) {
          row[constraintSlackIndex[i]] = 1;
        }
        // Exceso
        if (constraintSurplusIndex[i] !== -1) {
          row[constraintSurplusIndex[i]] = -1;
        }
        // Artificial
        if (constraintArtificialIndex[i] !== -1) {
          row[constraintArtificialIndex[i]] = 1;
        }
        // RHS
        let rhsVal = constraints[i].rhs;
        if (rhsVal < 0) {
          // Si RHS es negativo, multiplicamos por -1 la fila antes de armar (para mantener RHS >= 0)
          for (let j = 0; j < totalVars + 1; j++) row[j] = -row[j];
          row[totalVars] = -rhsVal;
        } else {
          row[totalVars] = rhsVal;
        }
        rows.push(row);
      }

      // Armamos la tabla de Fase 1
      currentTableau = [...rows, wRow];

      // Eliminar las variables artificiales de la fila W para que la base sea canónica
      // Restamos cada fila de restricción que tiene una variable artificial de la fila W
      for (let i = 0; i < numConstraints; i++) {
        if (constraintArtificialIndex[i] !== -1) {
          const aCol = constraintArtificialIndex[i];
          const factor = currentTableau[numConstraints][aCol]; // Debe ser -1
          if (Math.abs(factor + 1) < this.EPSILON) {
            for (let j = 0; j <= totalVars; j++) {
              currentTableau[numConstraints][j] += currentTableau[i][j];
            }
          }
        }
      }

      // Guardar iteración inicial de la Fase 1
      iterations.push({
        phase: 1,
        tableau: this.cloneMatrix(currentTableau),
        colHeaders: [...colHeaders],
        rowHeaders: [...rowHeaders, 'W'],
        basis: [...basis],
        pivotCol: -1,
        pivotRow: -1,
        pivotValue: null,
        description: 'Fase 1: Configuración inicial para minimizar la suma de variables artificiales.'
      });

      // Ejecutar simplex para la Fase 1
      const resPhase1 = this.runSimplexCore(1, currentTableau, basis, rowHeaders, colHeaders, iterations, 'W');
      
      // Evaluar factibilidad
      const wValue = currentTableau[numConstraints][totalVars];
      if (Math.abs(wValue) > 1e-5) {
        isFeasible = false;
      }
    }

    // --- FASE 2 ---
    if (isFeasible) {
      // 1. Eliminar variables artificiales de la tabla
      const phase2Vars = [];
      const phase2Indices = [];
      for (let j = 0; j < totalVars; j++) {
        if (!varNames[j].startsWith('a')) {
          phase2Vars.push(varNames[j]);
          phase2Indices.push(j);
        }
      }

      const totalVarsP2 = phase2Vars.length;
      colHeaders = [...phase2Vars, 'RHS'];

      // Construir tabla de Fase 2
      const rowsP2 = [];
      for (let i = 0; i < numConstraints; i++) {
        const row = new Array(totalVarsP2 + 1).fill(0);
        for (let j = 0; j < totalVarsP2; j++) {
          row[j] = currentTableau[i][phase2Indices[j]];
        }
        row[totalVarsP2] = currentTableau[i][totalVars]; // RHS
        rowsP2.push(row);
      }

      // Fila Z: Coeficientes de variables de decisión invertidos en signo (-c_j), holguras/excesos 0.
      const zRow = new Array(totalVarsP2 + 1).fill(0);
      for (let j = 0; j < totalVarsP2; j++) {
        const originalIndex = phase2Indices[j];
        if (originalIndex < numVars) {
          zRow[j] = -originalC[originalIndex];
        }
      }

      currentTableau = [...rowsP2, zRow];

      // Expresar la fila Z en forma canónica (eliminar coeficientes de las variables básicas actuales)
      for (let i = 0; i < numConstraints; i++) {
        const basicVarIdx = basis[i];
        // Encontrar en qué columna de la Fase 2 está la variable básica
        const basicColP2 = phase2Indices.indexOf(basicVarIdx);
        if (basicColP2 !== -1) {
          const factor = currentTableau[numConstraints][basicColP2];
          if (Math.abs(factor) > this.EPSILON) {
            for (let j = 0; j <= totalVarsP2; j++) {
              currentTableau[numConstraints][j] -= factor * currentTableau[i][j];
            }
          }
        }
      }

      // Guardar inicio de Fase 2
      iterations.push({
        phase: 2,
        tableau: this.cloneMatrix(currentTableau),
        colHeaders: [...colHeaders],
        rowHeaders: [...rowHeaders, 'Z'],
        basis: [...basis],
        pivotCol: -1,
        pivotRow: -1,
        pivotValue: null,
        description: hasArtificial 
          ? 'Fase 2: Región factible encontrada. Eliminamos las variables artificiales y restauramos la función objetivo Z original.' 
          : 'Fase Única: Iniciamos la resolución con el tablero simplex estándar.'
      });

      // Ejecutar simplex core para la Fase 2
      const resPhase2 = this.runSimplexCore(2, currentTableau, basis, rowHeaders, colHeaders, iterations, 'Z');
      
      finalTableauPhase2 = currentTableau;
      finalBasisPhase2 = basis;
    }

    // --- CONSTRUIR RESULTADO FINAL ---
    const result = {
      solved: true,
      status: 'optimal', // 'optimal' | 'infeasible' | 'unbounded'
      goal: goal,
      iterations: iterations,
      optimalValue: 0,
      variables: [],
      slacks: [],
      sensitivity: null
    };

    if (!isFeasible) {
      result.status = 'infeasible';
      result.optimalValue = null;
      return result;
    }

    // Verificar si la última iteración fue no acotada
    const lastIter = iterations[iterations.length - 1];
    if (lastIter.description.includes('no acotado') || lastIter.description.includes('ilimitado')) {
      result.status = 'unbounded';
      result.optimalValue = null;
      return result;
    }

    // Extraer valores de la tabla final
    const lastTable = finalTableauPhase2;
    const lastRowIdx = lastTable.length - 1;
    const lastColIdx = lastTable[0].length - 1;
    
    // Valor óptimo de Z
    let rawZ = lastTable[lastRowIdx][lastColIdx];
    if (goal === 'min') {
      // Revertir el cambio de signo de Z
      result.optimalValue = -rawZ;
    } else {
      result.optimalValue = rawZ;
    }

    // Extraer valores para todas las variables en Fase 2
    const phase2Indices = [];
    const phase2Names = [];
    for (let j = 0; j < totalVars; j++) {
      if (!varNames[j].startsWith('a')) {
        phase2Names.push(varNames[j]);
        phase2Indices.push(j);
      }
    }

    const varValues = new Array(totalVars).fill(0);
    for (let i = 0; i < numConstraints; i++) {
      const basicVar = finalBasisPhase2[i];
      varValues[basicVar] = lastTable[i][lastColIdx];
    }

    // Clasificar en Variables de decisión y de holgura/exceso
    for (let j = 0; j < numVars; j++) {
      const name = `x${j + 1}`;
      const val = varValues[j];
      const isBasic = finalBasisPhase2.includes(j);
      result.variables.push({
        name,
        value: this.cleanNumber(val),
        isBasic
      });
    }

    for (let j = numVars; j < totalVars; j++) {
      const name = varNames[j];
      if (name.startsWith('s') || name.startsWith('e')) {
        const val = varValues[j];
        const isBasic = finalBasisPhase2.includes(j);
        result.slacks.push({
          name,
          value: this.cleanNumber(val),
          isBasic
        });
      }
    }

    // --- ANÁLISIS DE SENSIBILIDAD ---
    // Calculamos el análisis de sensibilidad basándonos en la tabla óptima final.
    // Para las restricciones:
    // Precio sombra = Coeficiente en la fila Z de las variables de holgura/exceso correspondientes.
    // Rango permisible de RHS: x_B + delta * B^-1_i >= 0
    // Coeficientes Z: Rango de c_j donde los coeficientes reducidos siguen siendo >= 0.

    result.sensitivity = this.calculateSensitivity(
      goal, 
      c, 
      constraints, 
      finalTableauPhase2, 
      finalBasisPhase2, 
      phase2Names, 
      numVars, 
      numConstraints,
      constraintSlackIndex,
      constraintSurplusIndex
    );

    return result;
  }

  /**
   * Ejecuta el bucle principal de pivoteo de Simplex.
   */
  runSimplexCore(phase, tableau, basis, rowHeaders, colHeaders, iterations, objChar) {
    const numRows = tableau.length;
    const numCols = tableau[0].length;
    const objRowIdx = numRows - 1;
    const rhsColIdx = numCols - 1;

    let stepsCount = 0;
    const MAX_STEPS = 50; // Evitar bucle infinito

    while (stepsCount < MAX_STEPS) {
      stepsCount++;

      // 1. Encontrar la columna pivote (Variable que entra)
      // Buscamos el coeficiente más positivo (ya que maximizamos el objetivo en la tabla)
      // Nota: Si hay variables con coeficientes positivos en la fila de objetivo, entra la más positiva.
      let pivotCol = -1;
      let maxVal = this.EPSILON;

      for (let j = 0; j < rhsColIdx; j++) {
        // En la Fase 1, no pivotamos sobre variables artificiales que ya salieron de la base si es posible,
        // pero la regla estándar funciona simplemente buscando el valor positivo máximo en la fila W/Z.
        if (tableau[objRowIdx][j] > maxVal) {
          maxVal = tableau[objRowIdx][j];
          pivotCol = j;
        }
      }

      // Si no hay valores estrictamente positivos en la fila objetivo, ¡llegamos al óptimo de esta fase!
      if (pivotCol === -1) {
        break;
      }

      // 2. Encontrar la fila pivote (Variable que sale)
      // Aplicamos la prueba de la razón mínima (RHS / Elemento_Pivote_Columna > 0)
      let pivotRow = -1;
      let minRatio = Infinity;

      for (let i = 0; i < objRowIdx; i++) {
        const val = tableau[i][pivotCol];
        if (val > this.EPSILON) {
          const ratio = tableau[i][rhsColIdx] / val;
          if (ratio < minRatio) {
            minRatio = ratio;
            pivotRow = i;
          }
        }
      }

      // Si todos los elementos en la columna pivote son <= 0, el problema no está acotado (unbounded)
      if (pivotRow === -1) {
        iterations.push({
          phase: phase,
          tableau: this.cloneMatrix(tableau),
          colHeaders: [...colHeaders],
          rowHeaders: [...rowHeaders],
          basis: [...basis],
          pivotCol: pivotCol,
          pivotRow: -1,
          pivotValue: null,
          description: `¡Problema no acotado detectado! La columna de la variable entrante **${colHeaders[pivotCol]}** no tiene coeficientes positivos para aplicar la razón mínima. El valor de Z puede crecer infinitamente.`
        });
        return { success: false, reason: 'unbounded' };
      }

      const pivotValue = tableau[pivotRow][pivotCol];
      const enteringVar = colHeaders[pivotCol];
      const leavingVar = rowHeaders[pivotRow];

      // Registrar el paso antes de realizar las operaciones
      iterations.push({
        phase: phase,
        tableau: this.cloneMatrix(tableau),
        colHeaders: [...colHeaders],
        rowHeaders: [...rowHeaders],
        basis: [...basis],
        pivotCol: pivotCol,
        pivotRow: pivotRow,
        pivotValue: pivotValue,
        description: `Paso ${iterations.length}: La variable **${enteringVar}** entra a la base reemplazando a **${leavingVar}** (Fila ${pivotRow + 1}, Columna ${pivotCol + 1}). El elemento pivote es **${this.cleanNumber(pivotValue)}**.`
      });

      // 3. Realizar el Pivoteo (Operaciones de fila de Gauss-Jordan)
      // Normalizar la fila pivote
      for (let j = 0; j < numCols; j++) {
        tableau[pivotRow][j] /= pivotValue;
      }

      // Eliminar la columna pivote en las otras filas
      for (let i = 0; i < numRows; i++) {
        if (i !== pivotRow) {
          const factor = tableau[i][pivotCol];
          if (Math.abs(factor) > this.EPSILON) {
            for (let j = 0; j < numCols; j++) {
              tableau[i][j] -= factor * tableau[pivotRow][j];
            }
          }
        }
      }

      // Actualizar la base
      // Buscamos cuál es el índice real de la variable entrante en el conjunto total
      // Nota: En la Fase 2, colHeaders tiene nombres abreviados.
      const enteringVarIdx = colHeaders.indexOf(enteringVar);
      
      // Actualizar los registros de la base
      // La variable básica para la restricción 'pivotRow' es ahora la entrante.
      // Guardamos su índice en el mapeo de columnas local
      // Para reconstruir basis usamos el índice en colHeaders
      basis[pivotRow] = enteringVarIdx; 
      rowHeaders[pivotRow] = enteringVar;
    }

    // Agregar iteración final de la fase
    iterations.push({
      phase: phase,
      tableau: this.cloneMatrix(tableau),
      colHeaders: [...colHeaders],
      rowHeaders: [...rowHeaders],
      basis: [...basis],
      pivotCol: -1,
      pivotRow: -1,
      pivotValue: null,
      description: phase === 1 
        ? '¡Fase 1 completada! Se ha minimizado la suma de variables artificiales.'
        : '¡Solución óptima encontrada! No existen coeficientes positivos en la fila de costos reducidos (Z).'
    });

    return { success: true };
  }

  /**
   * Calcula el análisis de sensibilidad detallado.
   */
  calculateSensitivity(goal, c, constraints, optTableau, optBasis, colNames, numVars, numConstraints, slackIdx, surplusIdx) {
    const objRowIdx = optTableau.length - 1;
    const rhsColIdx = optTableau[0].length - 1;
    const zRow = optTableau[objRowIdx];

    const sensitivity = {
      constraints: [],
      variables: []
    };

    // --- 1. Sensibilidad de Restricciones (Recursos) ---
    for (let i = 0; i < numConstraints; i++) {
      const rel = constraints[i].relation;
      const b_i = constraints[i].rhs;
      let shadowPrice = 0;
      let slackVarName = '';

      // Determinar la variable de holgura o exceso que representa a esta restricción
      const sPos = slackIdx[i];
      const ePos = surplusIdx[i];

      if (sPos !== -1) {
        slackVarName = `s${i + 1}`;
      } else if (ePos !== -1) {
        slackVarName = `e${i + 1}`;
      }

      if (slackVarName) {
        // Encontrar columna correspondiente en la tabla óptima de la Fase 2
        const colIdx = colNames.indexOf(slackVarName);
        if (colIdx !== -1) {
          // El precio sombra es el coeficiente de la variable de holgura/exceso en la fila Z óptima
          // Pero depende de si maximizamos o minimizamos, y si es holgura o exceso.
          // En la tabla óptima de maximización (-Z en la fila de JS),
          // los costos reducidos de las variables de holgura representan el valor de la variable dual.
          const rawReducedCost = zRow[colIdx];
          
          if (rel === '<=') {
            // Para <=, shadow price = - costo reducido en la fila Z estándar.
            // Dado que en nuestra tabla maximizamos -Z_JS, el valor en la tabla óptima es -w_i.
            // Para maximizar Z, el precio sombra es w_i = - costo_reducido_JS (ya que maximizamos -Z en la fila).
            shadowPrice = -rawReducedCost;
          } else if (rel === '>=') {
            // Para >=, el surplus tiene coeficiente -1. Dual es negativo.
            shadowPrice = rawReducedCost;
          }
        }
      } else {
        // Para restricciones de igualdad (=), no tienen variable de holgura estándar,
        // pero su precio sombra se asocia con su variable artificial correspondiente.
        // Un enfoque simplificado para el usuario:
        // Si originalmente hubo Phase 1, podemos aproximar el precio sombra a través de perturbation
        // o dejarlo en 0 si no se cuenta con la variable de holgura en Fase 2.
        // Calculemos por perturbation si es necesario, o usemos el valor de la artificial si sobrevive (no factible)
        shadowPrice = 0; // Por defecto
      }

      // Ajustar precio sombra según el objetivo original (Max o Min)
      // Si el objetivo original era Min, el signo del precio sombra se invierte.
      if (goal === 'min') {
        shadowPrice = -shadowPrice;
      }

      // Calcular rango permisible para el RHS (b_i)
      // El rango es [b_i - delta_lower, b_i + delta_upper] donde el B^-1 * b >= 0 se mantiene.
      // La columna de B^-1 correspondiente a la restricción 'i' se encuentra en la columna
      // de la variable de holgura en la tabla óptima (para <= es la columna, para >= es -columna).
      let lowerBound = -Infinity;
      let upperBound = Infinity;

      if (slackVarName) {
        const colIdx = colNames.indexOf(slackVarName);
        if (colIdx !== -1) {
          const bInverseCol = [];
          const signFactor = (rel === '>=') ? -1 : 1;
          for (let r = 0; r < numConstraints; r++) {
            bInverseCol.push(optTableau[r][colIdx] * signFactor);
          }

          // Ratio test para los límites: x_B + delta * v >= 0  => delta >= -x_B / v
          const rhs = [];
          for (let r = 0; r < numConstraints; r++) {
            rhs.push(optTableau[r][rhsColIdx]);
          }

          let maxDeltaLower = -Infinity;
          let minDeltaUpper = Infinity;

          for (let r = 0; r < numConstraints; r++) {
            const v = bInverseCol[r];
            const xB = rhs[r];
            if (Math.abs(v) > this.EPSILON) {
              const ratio = -xB / v;
              if (v > 0) {
                // delta >= ratio => Límite inferior para la variación
                if (ratio > maxDeltaLower) maxDeltaLower = ratio;
              } else {
                // delta <= ratio => Límite superior para la variación
                if (ratio < minDeltaUpper) minDeltaUpper = ratio;
              }
            }
          }

          if (maxDeltaLower !== -Infinity) lowerBound = b_i + maxDeltaLower;
          else lowerBound = 0; // Físicamente el RHS no suele ser menor que 0
          
          if (minDeltaUpper !== Infinity) upperBound = b_i + minDeltaUpper;
        }
      }

      sensitivity.constraints.push({
        index: i + 1,
        relation: rel,
        rhs: b_i,
        shadowPrice: this.cleanNumber(shadowPrice),
        rangeLower: lowerBound === -Infinity ? '0' : this.cleanNumber(Math.max(0, lowerBound)),
        rangeUpper: upperBound === Infinity ? '∞' : this.cleanNumber(upperBound)
      });
    }

    // --- 2. Sensibilidad de Coeficientes de la Función Objetivo (c_j) ---
    for (let j = 0; j < numVars; j++) {
      const varName = `x${j + 1}`;
      const cCurrent = c[j];
      let lowerBound = -Infinity;
      let upperBound = Infinity;

      // El rango permisible depende de si la variable es básica o no básica en la solución óptima.
      const isBasic = optBasis.includes(j);

      if (!isBasic) {
        // Variable NO BÁSICA
        // Su costo reducido en la tabla final nos dice cuánto debe mejorar su coeficiente
        // en la función objetivo para que empiece a ser atractiva (entre a la base).
        // En una maximización, el costo reducido es c_j - z_j. Está en la fila Z óptima.
        // En nuestra tabla óptima (donde maximizamos -Z_JS):
        // costo_reducido_JS = z_j - c_j >= 0 => c_j <= z_j
        // Por lo tanto, el coeficiente actual c_j puede disminuir infinitamente (-infty)
        // y solo puede aumentar hasta z_j. El incremento permisible es el costo reducido.
        const colIdx = colNames.indexOf(varName);
        if (colIdx !== -1) {
          const reducedCost = optTableau[objRowIdx][colIdx]; // Siempre >= 0 en óptimo
          
          if (goal === 'max') {
            upperBound = cCurrent + reducedCost;
          } else { // min
            // Para minimización, puede aumentar infinitamente y solo disminuir hasta cCurrent - reducedCost
            lowerBound = cCurrent - reducedCost;
          }
        }
      } else {
        // Variable BÁSICA
        // Si cambia el coeficiente c_B de una variable básica, cambia toda la fila Z.
        // El cálculo exacto implica ratios en la tabla óptima.
        // Específicamente, para la variable básica correspondiente a la fila 'r':
        // delta * y_rj + z_j - c_j >= 0 (para todos los j no básicos).
        // Esto da límites inferiores y superiores para delta.
        const rowIdx = optBasis.indexOf(j);
        if (rowIdx !== -1) {
          let maxDeltaLower = -Infinity;
          let minDeltaUpper = Infinity;

          for (let colIdx = 0; colIdx < rhsColIdx; colIdx++) {
            // Evaluamos solo columnas no básicas
            const colVarName = colNames[colIdx];
            const colVarIdx = parseInt(colVarName.substring(1)) - 1;
            
            // Si la columna es una variable y no está en la base actual
            if (!optBasis.includes(colIdx)) {
              const y = optTableau[rowIdx][colIdx];
              const rc = optTableau[objRowIdx][colIdx]; // Costo reducido (siempre >= 0)

              if (Math.abs(y) > this.EPSILON) {
                const ratio = -rc / y;
                if (goal === 'max') {
                  if (y < 0) {
                    // delta >= ratio
                    if (ratio > maxDeltaLower) maxDeltaLower = ratio;
                  } else {
                    // delta <= ratio
                    if (ratio < minDeltaUpper) minDeltaUpper = ratio;
                  }
                } else { // min
                  if (y > 0) {
                    if (ratio > maxDeltaLower) maxDeltaLower = ratio;
                  } else {
                    if (ratio < minDeltaUpper) minDeltaUpper = ratio;
                  }
                }
              }
            }
          }

          if (maxDeltaLower !== -Infinity) lowerBound = cCurrent + maxDeltaLower;
          if (minDeltaUpper !== Infinity) upperBound = cCurrent + minDeltaUpper;
        }
      }

      sensitivity.variables.push({
        name: varName,
        currentCoefficient: cCurrent,
        rangeLower: lowerBound === -Infinity ? '−∞' : this.cleanNumber(lowerBound),
        rangeUpper: upperBound === Infinity ? '∞' : this.cleanNumber(upperBound)
      });
    }

    return sensitivity;
  }

  /**
   * Helpers matemáticos
   */
  cloneMatrix(matrix) {
    return matrix.map(row => [...row]);
  }

  cleanNumber(num) {
    if (Math.abs(num) < this.EPSILON) return 0;
    // Redondear a 4 decimales para evitar problemas de precisión flotante flotante
    return Math.round(num * 10000) / 10000;
  }
}

// Hacemos el resolvedor disponible globalmente
window.SimplexSolver = SimplexSolver;
