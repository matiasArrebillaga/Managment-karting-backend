import { validarId } from "../../utils/validar";
import { AppError } from "../../middleware/error.middleware";
import {prisma} from "../../config/prisma"
import { UpdatePersona , CreatePersona } from "./persona.interface"
import bcrypt from "bcryptjs";

class PersonaService {
    private validarDatos(data: CreatePersona | UpdatePersona) {
        for (const campo of ["nombre", "apellido", "dni", "mail", "telefono"] as const) {
            const valor = data[campo];
            if (valor !== undefined && (typeof valor !== "string" || valor.trim().length === 0 || valor.trim().length > 45)) {
                throw new AppError(`El campo ${campo} debe ser un texto de entre 1 y 45 caracteres`);
            }
        }
        // algo@algo.algo, sin espacios
        if (data.mail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.mail.trim())) {
            throw new AppError("El mail no tiene un formato válido");
        }
        if (data.contraseña !== undefined && (typeof data.contraseña !== "string" || data.contraseña.length < 8 || data.contraseña.length > 255)) {
            throw new AppError("La contraseña debe tener entre 8 y 255 caracteres");
        }
        if (data.fechaNacimiento !== undefined) {
            const fecha = new Date(data.fechaNacimiento);
            if (Number.isNaN(fecha.getTime())) throw new AppError("La fecha de nacimiento no es válida");
            if (fecha > new Date()) throw new AppError("La fecha de nacimiento no puede ser futura");
        }
        for (const campo of ["Localidades_idLocalidades"] as const) {
            if (data[campo] !== undefined && !Number.isInteger(data[campo])) {
                throw new AppError(`El campo ${campo} debe ser un identificador entero`);
            }
        }
    }

async create(data: CreatePersona) {
    return this.crearPersonaConRol(data, "CLIENTE");
}

async crearEmpleado(data: CreatePersona) {
    return this.crearPersonaConRol(data, "EMPLEADO");
}

private async crearPersonaConRol(
    data: CreatePersona,
    nombreRol: string
) {
    this.validarDatos(data);

    const mail = data.mail.trim().toLowerCase();

    const personaExistente = await prisma.personas.findFirst({
        where: { mail }
    });

    if (personaExistente) {
        throw new AppError("El mail ya está registrado");
    }

    const localidad = await prisma.localidades.findUnique({
        where: {
            idLocalidades: data.Localidades_idLocalidades
        }
    });

    if (!localidad) {
        throw new AppError("La localidad ingresada no existe");
    }

    const rol = await prisma.roles.findFirst({
        where: { nombre: nombreRol }
    });

    // esto podria no estar, si pasamos un parametro fijo con ese nombre es porque el rol ya esta definido
    if (!rol) {
        throw new AppError(`El rol ${nombreRol} no existe`);
    }

    const fechaNacimiento = new Date(data.fechaNacimiento);

    if (Number.isNaN(fechaNacimiento.getTime())) {
        throw new AppError("La fecha de nacimiento no es válida");
    }

    const contraseñaHasheada = await bcrypt.hash(
        data.contraseña,
        10
    );

    // el cliente arranca con la licencia de menor nivel, vigente por 1 año
    const tipoInicial = nombreRol === "CLIENTE"
        ? await prisma.tiposlicencias.findFirst({ orderBy: { nivel: "asc" } })
        : null;
    const hoy = new Date();
    const vencimiento = new Date(hoy);
    vencimiento.setFullYear(hoy.getFullYear() + 1);

    const persona = await prisma.personas.create({
    data: {
        nombre: data.nombre.trim(),
        apellido: data.apellido.trim(),
        dni: data.dni.trim(),
        fechaNacimiento,
        mail,
        telefono: data.telefono.trim(),
        Localidades_idLocalidades: data.Localidades_idLocalidades,
        contraseña: contraseñaHasheada,
        idRol: rol.idRol,

        // solo el cliente se crea con licencia
        ...(tipoInicial && {
            licencias: {
                create: {
                    fechaEmision: hoy,
                    fechaVencimiento: vencimiento,
                    TiposLicencias_idTipoLicencia:
                        tipoInicial.idTipoLicencia
                }
            }
        })
    }
});

    const { contraseña, ...personaSinContraseña } = persona;

    return personaSinContraseña;
}

//Obtenemos todas las personas activas 
    async getAll(){
        return await prisma.personas.findMany({
            where : {activo : true} , 
            omit: { contraseña: true }
        });
    }
    async getById(idPersona:number){
        validarId(idPersona);
        return await prisma.personas.findUnique({
            where: {idPersona},
            omit: {contraseña: true}
        });
    }

    async update(idPersona: number, data: UpdatePersona) {
  validarId(idPersona);
  this.validarDatos(data);

  if (data.mail !== undefined) {
    const existente = await prisma.personas.findFirst({
      where: {
        mail: data.mail.trim().toLowerCase(),
        NOT: { idPersona }
      }
    });

    if (existente) {
      throw new AppError("El mail ya está registrado");
    }
  }

  if (
    data.Localidades_idLocalidades !== undefined &&
    !await prisma.localidades.findUnique({
      where: {
        idLocalidades: data.Localidades_idLocalidades
      }
    })
  ) {
    throw new AppError("La localidad ingresada no existe");
  }

  // solo los campos que vinieron
  const datos = {
    ...(data.nombre !== undefined && {
      nombre: data.nombre.trim()
    }),
    ...(data.apellido !== undefined && {
      apellido: data.apellido.trim()
    }),
    ...(data.dni !== undefined && {
      dni: data.dni.trim()
    }),
    ...(data.mail !== undefined && {
      mail: data.mail.trim().toLowerCase()
    }),
    ...(data.telefono !== undefined && {
      telefono: data.telefono.trim()
    }),
    ...(data.fechaNacimiento !== undefined && {
      fechaNacimiento: new Date(data.fechaNacimiento)
    }),
    ...(data.contraseña !== undefined && {
      contraseña: await bcrypt.hash(data.contraseña, 10)
    }),
    ...(data.Localidades_idLocalidades !== undefined && {
      Localidades_idLocalidades: data.Localidades_idLocalidades
    })
  };

  return await prisma.personas.update({
    where: { idPersona },
    data: datos,
    omit: { contraseña: true }
  });
}


    async borrarPersona(idPersona: number) {
    validarId(idPersona);

    const persona = await prisma.personas.findUnique({
        where: { idPersona },
        include: {
            rol: true
        }
    });

    if (!persona) {
        throw new AppError("La persona no existe");
    }

    const nombreRol = persona.rol.nombre.toUpperCase();

    // Si es CLIENTE, realizamos una baja lógica
    if (nombreRol === "CLIENTE") {
        return await prisma.personas.update({
            where: { idPersona },
            data: {
                activo: false
            }
        });
    }

    // Si es EMPLEADO, realizamos una baja física
    if (nombreRol === "EMPLEADO") {
        return await prisma.personas.delete({
            where: { idPersona }
        });
    }

    throw new Error("No se permite eliminar personas con este rol");
}

    // asigna un rol, P2025 -> 404 si la persona no existe
    async asignarRol(idPersona: number, nombreRol: string) {
        validarId(idPersona);
        // sin esto un nombreRol undefined trae el primer rol
        if (typeof nombreRol !== "string" || nombreRol.trim() === "") throw new AppError("nombreRol es obligatorio");
        const rol = await prisma.roles.findFirst({ where: { nombre: nombreRol.trim() } });
        if (!rol) throw new AppError(`El rol ${nombreRol} no existe`);
        return await prisma.personas.update({
            where: { idPersona },
            data: { idRol: rol.idRol },
            omit: { contraseña: true }
        });
    }
}
export default new PersonaService();