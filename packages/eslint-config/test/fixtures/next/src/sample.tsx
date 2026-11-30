// Fixture do preset `next`: hook chamado dentro de condição.
import { useState } from 'react';

export function Sample({ show }: { show: boolean }) {
  if (show) {
    const [value] = useState(0);
    return <p>{value}</p>;
  }
  return null;
}
