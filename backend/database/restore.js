const fs = require('fs');
const path = require('path');
const { BSON } = require('bson');
const mongoose = require('mongoose');
const { dbConnection } = require('./config');
require('dotenv').config();

const backupPath = path.join(__dirname, '../../backup');

const restoreBackup = async () => {
    try {
        await dbConnection();
        console.log('Conectado a la BD para restauración...');

        const files = fs.readdirSync(backupPath).filter(f => f.endsWith('.bson'));

        if (files.length === 0) {
            console.log('No se encontraron archivos .bson en la carpeta de backup');
            return;
        }

        for (const file of files) {
            const collectionName = file.replace('.bson', '').toLowerCase(); // Simplificación, idealmente leer metadata si existe
            // Intentar obtener el nombre real de la colección desde el metadata si existe
            const metadataFile = file.replace('.bson', '.metadata.json');
            let realCollectionName = collectionName;

            if (fs.existsSync(path.join(backupPath, metadataFile))) {
                try {
                    const metadata = JSON.parse(fs.readFileSync(path.join(backupPath, metadataFile)));
                    if (metadata.collectionName) {
                        realCollectionName = metadata.collectionName;
                    }
                } catch (e) {
                    console.log(`Error leyendo metadata para ${file}, usando nombre de archivo.`);
                }
            }

            console.log(`Procesando ${file} -> Colección: ${realCollectionName}`);

            // Leer archivo BSON
            const buffer = fs.readFileSync(path.join(backupPath, file));

            // Decodificar secuencia de documentos BSON
            const documents = [];
            let offset = 0;

            try {
                while (offset < buffer.length) {
                    // El primer campo de un documento BSON es el tamaño (int32 little-endian)
                    // BSON spec: https://bsonspec.org/spec.html
                    const size = buffer.readInt32LE(offset);
                    if (size <= 0 || size > (buffer.length - offset)) {
                        console.error(`Tamaño de documento inválido en ${file} offset ${offset}. Deteniendo lectura del archivo.`);
                        break;
                    }

                    const docBuffer = buffer.slice(offset, offset + size);
                    const doc = BSON.deserialize(docBuffer);
                    documents.push(doc);

                    offset += size;
                }
            } catch (err) {
                console.error(`Error decodificando ${file}: ${err.message}`);
                continue;
            }

            if (documents.length > 0) {
                // Obtener acceso a la colección directamente a través de mongoose connection
                // Esto evita necesitar definir Modelos para cada colección
                const collection = mongoose.connection.collection(realCollectionName);

                // Limpiar colección actual
                try {
                    await collection.drop();
                    console.log(` - Colección ${realCollectionName} eliminada (drop).`);
                } catch (e) {
                    // Ignorar error si la colección no existe
                    if (e.code !== 26) { // 26 = NamespaceNotFound
                        console.log(` - Aviso al hacer drop de ${realCollectionName}: ${e.message}`);
                    }
                }

                // Insertar documentos
                await collection.insertMany(documents);
                console.log(` - ${documents.length} documentos insertados en ${realCollectionName}`);
            } else {
                console.log(` - ${file} estaba vacío o no contenía documentos válidos.`);
            }
        }

        console.log('\nRestauración completada con éxito.');

    } catch (error) {
        console.error('Error crítico en la restauración:', error);
    } finally {
        await mongoose.disconnect();
        console.log('Conexión cerrada.');
    }
};

restoreBackup();
