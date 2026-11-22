import { AppError } from "../../middleware/error.middleware";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {prisma} from "../../config/prisma"
import {IRegisterDTO, ILoginDTO } from "./auth.interface"
import personaService from "../persona/persona.service"
// service de auth aca es la diferencia con un crud simple
const JWT_SECRET = process.env.JWT_SECRET as string; // clave de entorno
const JWT_EXPIRES_IN = "1h"; // corto porque el rol viaja en el token

class AuthService {

    async register(data: IRegisterDTO) {
        const fechaNacimiento = new Date(data.fechaNacimiento); // transforma la data en fecha

        if (Number.isNaN(fechaNacimiento.getTime())) { // valida que sea un numero valido
            throw new AppError("La fecha de nacimiento no es válida");
        }
        const asignarActivo = true; // asigna el estado activo por defecto al crear la persona
        // llama al service create de persona con los datos
        return personaService.create({
            nombre: data.nombre,
            apellido: data.apellido,
            dni: data.dni,
            fechaNacimiento,
            mail: data.mail,
            telefono: data.telefono,
            Localidades_idLocalidades: data.Localidades_idLocalidades,
            contraseña: data.contraseña,
            activo : asignarActivo
        });
    }
// logica del login y manejo de tokens
async login(data: ILoginDTO) {
    const persona = await prisma.personas.findUnique({
        where: { mail: String(data.mail ?? "").trim().toLowerCase() },
        include: {
            rol: true
        }
    });

    if (!persona) {
        throw new AppError("Credenciales invalidas", 401);
    }

    const contraseñaValida = await bcrypt.compare(
        data.contraseña,
        persona.contraseña
    );

    if (!contraseñaValida || !persona.activo) {
        throw new AppError("Credenciales invalidas", 401);
    }

    const token = jwt.sign(
        {
            idPersona: persona.idPersona,
            mail: persona.mail,
            rol: persona.rol.nombre
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
    );

    const { contraseña, ...personaSinContraseña } = persona;

    return {
        token,
        persona: personaSinContraseña
    };
}
}
export default new AuthService();