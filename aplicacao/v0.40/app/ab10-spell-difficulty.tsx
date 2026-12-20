'use client';

import { useState, type FormEvent } from 'react';
import { ab10SpellDifficulty } from '../lib/ab10';

export function AB10SpellDifficulty() {
  const [result, setResult] = useState<number | null>(null);
  const [error, setError] = useState('');

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const core = String(data.get('core') ?? '').trim();
    const runes = String(data.get('runes') ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const number = (value: string) => Number(value.replace(',', '.'));
    try {
      if (!core || runes.some(line => !/^-?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(line))) {
        throw new Error('Informe o valor do núcleo e um número por linha para as runas.');
      }
      setResult(ab10SpellDifficulty(number(core), runes.map(number)));
      setError('');
    } catch (cause) {
      setResult(null);
      setError((cause as Error).message);
    }
  }

  return <form className="action-group wrap" aria-label="Calcular a dificuldade da magia" onSubmit={calculate}
    onChange={() => { setResult(null); setError(''); }}>
    <label className="form-label">Dificuldade do núcleo
      <input name="core" type="number" step="any" required />
    </label>
    <label className="form-label">Dificuldades das runas, uma por linha
      <textarea name="runes" rows={3} maxLength={2000} />
    </label>
    <button type="submit" className="button secondary">Somar dificuldades</button>
    {result !== null && <output aria-live="polite">Dificuldade da magia: {result.toLocaleString('pt-BR')}</output>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>;
}
