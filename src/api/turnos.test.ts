import { describe, expect, it } from 'vitest';
import { mapTurnos } from './posnbr';
import { turnoOf } from '../data/outbox';

describe('mapTurnos (GET /turnos/)', () => {
  it('limpia el relleno CHAR y descarta filas sin id', () => {
    const data = {
      success: true, message: 'Turnos Obtenidos correctamente:',
      turnos: [{ idTurno: '1', Turno: 'TURNO 1                       ' }, { idTurno: 2, Turno: 'TURNO 2  ' }, { idTurno: ' ', Turno: 'X' }, { idTurno: '3', Turno: '  ' }]
    };
    expect(mapTurnos(data)).toEqual([{ id: '1', name: 'TURNO 1' }, { id: '2', name: 'TURNO 2' }, { id: '3', name: 'Turno 3' }]);
  });

  it('success:false o sin arreglo es un error', () => {
    expect(() => mapTurnos({ success: false, message: 'Sin datos' })).toThrow(/turnos/);
    expect(() => mapTurnos({ success: true })).toThrow(/turnos/);
  });
});

describe('turnoOf', () => {
  it('convierte el id del turno a número; sin turno o no numérico da undefined', () => {
    expect(turnoOf({ turno: '2' })).toBe(2);
    expect(turnoOf({ turno: 3 })).toBe(3);
    expect(turnoOf({ turno: 'A' })).toBeUndefined();
    expect(turnoOf({})).toBeUndefined();
    expect(turnoOf(null)).toBeUndefined();
  });
});
