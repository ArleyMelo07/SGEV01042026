const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Usuario = require('../models/usuario');
const { dbConnection } = require('./config');
require('dotenv').config();

const seedAdmin = async () => {
    try {
        // Conectar a la base de datos
        await dbConnection();

        const email = 'administrador@gmail.com';
        const password = 'cocacola'; // Contraseña por defecto

        // Verificar si ya existe el usuario
        const existeUsuario = await Usuario.findOne({ correo: email });

        if (existeUsuario) {
            console.log('El usuario administrador ya existe.');
            return;
        }

        // Encriptar contraseña
        const salt = bcrypt.genSaltSync();
        const hashedPassword = bcrypt.hashSync(password, salt);

        // Crear usuario admin
        const adminUser = new Usuario({
            nombre: 'Administrador Principal',
            correo: email,
            password: hashedPassword,
            rol: 'ADMIN_ROLE',
            estado: true,
            sexo: 'M'
        });

        await adminUser.save();
        console.log(`Usuario administrador creado con éxito:
      Correo: ${email}
      Password: ${password}
      Rol: ADMIN_ROLE`);

    } catch (error) {
        console.error('Error al ejecutar el seed:', error);
    } finally {
        // Cerrar conexión
        await mongoose.disconnect();
        console.log('Conexión a la BD cerrada');
    }
};

seedAdmin();
