import pool from "./config/db";

async function probarConexion() {
    try {
        const resultado = await pool.query("SELECT NOW()");
        console.log("Conexión exitosa:", resultado.rows[0]);
    } catch (error) {
        console.error("Error de conexión:", error);
    } finally {
        await pool.end();
    }
}

probarConexion();