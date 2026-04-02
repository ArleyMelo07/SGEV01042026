const multer = require('multer');

// Configuración de multer
const { v4: uuidv4 } = require('uuid');

const fs = require('fs');
const path = require('path');

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Directorio donde se guardarán los archivos
        const uploadPath = path.join(__dirname, '../public/uploads');
        if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
        }
        cb(null, uploadPath);
    },
    filename: function (req, file, cb) {
        // Nombre del archivo con UUID para evitar colisiones
        const extension = file.originalname.split('.').pop();
        cb(null, `${uuidv4()}.${extension}`);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 1024 * 1024 * 5, // Tamaño máximo del archivo (5MB en este ejemplo)
    },
    fileFilter: function (req, file, cb) {
        // Validar el tipo de archivo permitido (solo pdf en este ejemplo)
        // if (file.mimetype !== 'application/pdf') {
        //     return cb(new Error('Solo se permiten archivos PDF'));
        // }
        cb(null, true);
    },
});

module.exports = upload;

