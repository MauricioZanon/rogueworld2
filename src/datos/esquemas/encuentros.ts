import { esquemaCantidadRecolectada } from './componentes';
import { esquemaId } from './definiciones';
import { esquemaNiveles } from './niveles';
import { z } from './zod';

/** Los de un grupo que son de un mismo actor. */
const esquemaMiembro = z.strictObject({
	id: esquemaId,
	/** Cuántos, en el primer nivel del grupo: un número o entre dos. */
	cantidad: esquemaCantidadRecolectada,
	/** Cuántos más por cada nivel después del primero, redondeando la suma: con 0,5, uno más cada dos niveles. */
	porNivel: z.number().min(0).optional(),
});

/**
 * Lo que hace un grupo en el lugar que lo pide: `errantes`, los que deambulan; `guardianes`, los que esperan quietos; `jefe`, uno que
 * aparece solo donde se lo pide; `unico`, el de una locación sola (el señor del túmulo, CRE-1 de `specs/archivo/61-criaturas.md`), que se pide por
 * su id (`grupo`) y no con su facción. Un grupo sin `rol` sirve para todo menos para esos dos.
 */
export const ROLES_DE_GRUPO = ['errantes', 'guardianes', 'jefe', 'unico'] as const;

/** Los roles de los grupos que aparecen solo donde se los pide: los que no cuentan para que una facción tenga un grupo en cada nivel. */
export const esAparte = (rol: RolDeGrupo | undefined): boolean => rol === 'jefe' || rol === 'unico';
export type RolDeGrupo = typeof ROLES_DE_GRUPO[number];

/**
 * Un grupo de `encuentros.json` (spec `specs/archivo/57-niveles-del-mundo.md`, ENU-1): quiénes aparecen juntos, de qué facción y en qué
 * niveles del mundo. Con qué pelea y qué lleva cada uno está en su definición. No tiene nombre visible.
 */
export const esquemaEncuentro = z.strictObject({
	id: esquemaId,
	/** La facción que se pide (`facciones.json`). */
	faccion: esquemaId,
	niveles: esquemaNiveles,
	/** Su peso entre los grupos de su facción que aceptan el nivel. */
	peso: z.number().positive(),
	rol: z.enum(ROLES_DE_GRUPO).optional(),
	/** Un actor más, uno solo: va primero. */
	jefe: esquemaId.optional(),
	miembros: z.array(esquemaMiembro).min(1, { error: 'tiene que haber al menos un miembro' }),
});

export type DatosEncuentro = z.infer<typeof esquemaEncuentro>;
