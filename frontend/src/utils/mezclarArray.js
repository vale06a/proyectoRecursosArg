// Fisher-Yates shuffle, no destructivo (devuelve una copia nueva). Se usa
// para elegir noticias al azar cuando la provincia seleccionada es "Todas".
export function mezclarArray(array) {
  const copia = [...array];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}
