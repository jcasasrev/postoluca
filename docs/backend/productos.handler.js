// Handler de referencia para GET /api/posnbr/productos/:kosu/:kobo  (backend posnbr, NO se ejecuta en este repo).
// Cambios vs. la versión anterior:
//  - kosu/kobo parametrizados (antes interpolados: inyección SQL).
//  - Paginación por cursor (?limit=500&after=<codigo>) → { data, nextCursor }.
//  - OUTER APPLY TOP 1 para la imagen (el LEFT JOIN duplicaba productos con varios enlaces IMAGEN).
//  - JOINs explícitos y errores con HTTP 500 (antes la petición quedaba colgada).
const sql = require('mssql');

const MAX_LIMIT = 1000;

async function productos(req, res) {
  const { kosu, kobo } = req.params;
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 500, 1), MAX_LIMIT);
  const after = typeof req.query.after === 'string' ? req.query.after.trim() : '';

  try {
    const pool = await obtenerConexion();
    const result = await pool.request()
      .input('kosu', sql.VarChar(10), kosu)
      .input('kobo', sql.VarChar(10), kobo)
      .input('after', sql.VarChar(20), after)
      .input('take', sql.Int, limit + 1) // una fila de más para saber si hay otra página
      .query(`
        SELECT TOP (@take)
               RTRIM(p.KOPR)      AS codigo,
               RTRIM(p.NOKOPR)    AS descripcion,
               pub.PP01UD         AS publico,
               may.PP01UD         AS mayoreo,
               RTRIM(p.FMPR)      AS familia,
               inv.STFI1          AS existencia,
               RTRIM(p.KOGE)      AS codigosat,
               RTRIM(p.NODIM1)    AS unidadsat,
               COALESCE(img.LINK, '') AS img,
               p.RLUD             AS rludpr,
               p.UD01PR           AS ud01pr,
               p.UD02PR           AS ud02pr
          FROM BALONA.dbo.MAEPR  p   WITH (NOLOCK)
          JOIN BALONA.dbo.TABPRE pub WITH (NOLOCK) ON pub.KOPR = p.KOPR AND pub.KOLT = 'Z1P'
          JOIN BALONA.dbo.TABPRE may WITH (NOLOCK) ON may.KOPR = p.KOPR AND may.KOLT = 'MMP'
          JOIN BALONA.dbo.MAEST  inv WITH (NOLOCK) ON inv.KOPR = p.KOPR AND inv.KOSU = @kosu AND inv.KOBO = @kobo
          OUTER APPLY (
                SELECT TOP 1 l.LINK
                  FROM BALONA.dbo.MAEPRLNK l WITH (NOLOCK)
                 WHERE l.KOPR = p.KOPR AND l.REFEREN = 'IMAGEN'
                 ORDER BY l.LINK
          ) img
         WHERE p.TIPR = 'FPN'
           AND (@after = '' OR p.KOPR > @after)
         ORDER BY p.KOPR
      `);

    const rows = result.recordset;
    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    res.json({ data, nextCursor: hasMore ? data[data.length - 1].codigo : null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Error al consultar productos' });
  }
}

module.exports = { productos };
