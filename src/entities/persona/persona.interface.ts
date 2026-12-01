export interface IPersona {
    idPersona: number;
    nombre: string;
    apellido: string;
    dni: string;
    fechaNacimiento: Date;
    mail: string;
    telefono: string;
    Localidades_idLocalidades: number;
    idRol: number;
    //agregamos el estado de la persona el cual indica si es un cliente activo o no 
    activo: boolean;
}

export type CreatePersona =
    Omit<IPersona, "idPersona" | "idRol" | "activo">
    //obliga a enviar el campo contraseña para crear una persona
    & { contraseña: string };   
export type UpdatePersona = Partial<CreatePersona>;
