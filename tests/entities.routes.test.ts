import request from "supertest";
import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../src/middleware/error.middleware";

jest.mock("../src/config/prisma");
jest.mock("../src/entities/karting/karting.service");
jest.mock("../src/entities/persona/persona.service");
jest.mock("../src/entities/localidad/localidad.service");
jest.mock("../src/entities/circuito/circuito.service");
jest.mock("../src/entities/rol/rol.service");
jest.mock("../src/entities/tipoLicencia/tiposLicencias.service");
jest.mock("../src/entities/tipoKarting/tiposKarting.service");
jest.mock("../src/entities/torneo/torneo.service");
jest.mock("../src/entities/licencia/licencia.service");
jest.mock("../src/entities/reserva/reserva.service");
jest.mock("../src/entities/carrera/carrera.service");
jest.mock("../src/entities/participacion/participacion.service");
jest.mock("../src/entities/inscripcion/inscripcion.service");
jest.mock("../src/entities/auth/auth.service");

import app from "../src/app";
import kartingService from "../src/entities/karting/karting.service";
import personaService from "../src/entities/persona/persona.service";
import localidadService from "../src/entities/localidad/localidad.service";
import circuitoService from "../src/entities/circuito/circuito.service";
import rolService from "../src/entities/rol/rol.service";
import tipoLicenciaService from "../src/entities/tipoLicencia/tiposLicencias.service";
import tipoKartingService from "../src/entities/tipoKarting/tiposKarting.service";
import torneoService from "../src/entities/torneo/torneo.service";
import licenciaService from "../src/entities/licencia/licencia.service";
import reservaService from "../src/entities/reserva/reserva.service";
import carreraService from "../src/entities/carrera/carrera.service";
import participacionService from "../src/entities/participacion/participacion.service";
import inscripcionService from "../src/entities/inscripcion/inscripcion.service";
import authService from "../src/entities/auth/auth.service";

const token = (rol: string) =>
    jwt.sign(
        { idPersona: 1, mail: "test@test.com", rol },
        process.env.JWT_SECRET as string,
        { expiresIn: "1h" }
    );

type ServiceMock = Record<string, jest.Mock>;
type LooseMock = {
    mockResolvedValue(value: unknown): unknown;
};

const looseMock = (value: unknown) => value as LooseMock;
const looseService = (value: unknown) => value as ServiceMock;

const services = [
    kartingService,
    personaService,
    localidadService,
    circuitoService,
    rolService,
    tipoLicenciaService,
    tipoKartingService,
    torneoService,
    licenciaService,
    reservaService,
    carreraService,
    participacionService,
] as unknown as ServiceMock[];

// bodies minimos que pasan requireFields en cada POST (el service esta mockeado)
const persona = {
    nombre: "Ana", apellido: "Gomez", dni: "123", fechaNacimiento: "2000-01-01",
    mail: "test@test.com", telefono: "111", contraseña: "secreta12", Localidades_idLocalidades: 1,
};
const bodies: Record<string, object> = {
    "/api/kartings": { categoria: "A", modelo: "M", estado: "disponible", fechaAdquisicion: "2024-01-01", TiposKarting_idTiposKarting: 1 },
    "/api/personas": persona,
    "/api/localidades": { nombre: "Rosario" },
    "/api/circuitos": { distancia: 1000, dificultad: "media", maximo: 10 },
    "/api/tiposLicencias": { nombre: "B", descripcion: "basica", nivel: 1 },
    "/api/tiposKartings": { nombre: "Pro", descripcion: "rapido", precioHora: 100, TiposLicencias_idTipoLicenciaMinima: 1 },
    "/api/torneos": { nombre: "T", descripcion: "D", cupoMaximo: 10, fechaInicio: "2026-12-01", fechaFin: "2026-12-10", TiposLicencias_idTipoLicencia: 1 },
    "/api/licencias": { fechaEmision: "2026-01-01", fechaVencimiento: "2027-01-01", Personas_idPersona: 1, TiposLicencias_idTipoLicencia: 1 },
    "/api/carreras": { fechaCarrera: "2026-12-05", horaInicio: "10:00", horaFin: "11:00", Torneos_idTorneos: 1, Circuitos_idCircuitos: 1, kartings: [1] },
    "/api/participaciones": { Carrera_Torneos_idTorneos: 1, Carrera_Circuitos_idCircuitos: 1, Carrera_fecha: "2026-12-05", Personas_idPersona: 1, posicion_final: 1, tiempo: "00:10:00" },
};

beforeEach(() => {
    jest.clearAllMocks();
    for (const service of services) {
        looseMock(service.getAll).mockResolvedValue([]);
        looseMock(service.getById).mockResolvedValue({});
        // reserva ya no expone create(): su unica via de alta es realizarReserva(),
        // que es la que valida y calcula el monto. rol solo tiene lectura
        if (service.create) looseMock(service.create).mockResolvedValue({});
        if (service.update) looseMock(service.update).mockResolvedValue({});
        //comprobamos si el servicio tiene un método delete antes de configurarlo
        if ("delete" in service) {
        looseMock(service.delete).mockResolvedValue({});
        }
    }
    looseMock(personaService.borrarPersona).mockResolvedValue({});
    looseMock(reservaService.realizarReserva).mockResolvedValue({});
    looseMock(carreraService.crearCarrera).mockResolvedValue({});
    looseMock(participacionService.registrarParticipacion).mockResolvedValue({});
    looseMock(participacionService.registrarResultadosCarrera).mockResolvedValue([]);
});

describe("rutas protegidas de todas las entidades", () => {
    const routes = [
        ["/api/kartings", "CLIENTE", kartingService],
        ["/api/personas", "ADMIN", personaService],
        ["/api/localidades", "CLIENTE", localidadService],
        ["/api/circuitos", "CLIENTE", circuitoService],
        ["/api/roles", "ADMIN", rolService],
        ["/api/tiposLicencias", "EMPLEADO", tipoLicenciaService],
        ["/api/tiposKartings", "EMPLEADO", tipoKartingService],
        ["/api/torneos", "CLIENTE", torneoService],
        ["/api/licencias", "EMPLEADO", licenciaService],
        ["/api/reservas", "EMPLEADO", reservaService],
        ["/api/carreras", "CLIENTE", carreraService],
        ["/api/participaciones", "EMPLEADO", participacionService],
        // el listado completo dejo de ser visible para un CLIENTE: ahora usa /mias
        ["/api/inscripciones", "EMPLEADO", inscripcionService],
    ] as const;

    it.each(routes)("rechaza sin token la ruta %s", async (path, _role, service) => {
        const response = await request(app).get(path);

        expect(response.status).toBe(401);
        expect(service.getAll).not.toHaveBeenCalled();
    });

    it("rechaza con 401 un token firmado con otro secreto", async () => {
        const falso = jwt.sign({ idPersona: 1, mail: "x@x.com", rol: "ADMIN" }, "otro-secreto");
        const response = await request(app)
            .get("/api/kartings")
            .set("Authorization", `Bearer ${falso}`);

        expect(response.status).toBe(401);
        expect(kartingService.getAll).not.toHaveBeenCalled();
    });

    it("rechaza con 401 un token vencido", async () => {
        const vencido = jwt.sign(
            { idPersona: 1, mail: "x@x.com", rol: "ADMIN", exp: Math.floor(Date.now() / 1000) - 60 },
            process.env.JWT_SECRET as string
        );
        const response = await request(app)
            .get("/api/kartings")
            .set("Authorization", `Bearer ${vencido}`);

        expect(response.status).toBe(401);
    });

    it.each(routes)("permite consultar %s con un rol autorizado", async (path, role, service) => {
        const response = await request(app)
            .get(path)
            .set("Authorization", `Bearer ${token(role)}`);

        expect(response.status).toBe(200);
        expect(service.getAll).toHaveBeenCalledTimes(1);
    });
});

describe("roles de localidades, tiposKartings y licencias", () => {
    it.each([
        // el ADMIN da de alta personas y necesita listar las localidades
        ["/api/localidades", "ADMIN"],
        ["/api/localidades/1", "ADMIN"],
        // el CLIENTE tiene que ver el precioHora antes de reservar
        ["/api/tiposKartings", "CLIENTE"],
        ["/api/tiposKartings/1", "CLIENTE"],
        // el CLIENTE ve qué licencia pide cada torneo y filtra por ella
        ["/api/tiposLicencias", "CLIENTE"],
        ["/api/tiposLicencias/1", "CLIENTE"],
    ] as const)("permite GET %s a un %s", async (path, role) => {
        const response = await request(app)
            .get(path)
            .set("Authorization", `Bearer ${token(role)}`);

        expect(response.status).toBe(200);
    });

    it("un ADMIN emite y corrige una licencia", async () => {
        const alta = await request(app)
            .post("/api/licencias")
            .set("Authorization", `Bearer ${token("ADMIN")}`)
            .send(bodies["/api/licencias"]);
        expect(alta.status).toBe(201);

        const cambio = await request(app)
            .patch("/api/licencias/1")
            .set("Authorization", `Bearer ${token("ADMIN")}`)
            .send({ actualizado: true });
        expect(cambio.status).toBe(200);
    });

    it("un CLIENTE sigue sin poder emitir licencias", async () => {
        const response = await request(app)
            .post("/api/licencias")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send({});

        expect(response.status).toBe(403);
        expect((licenciaService.create as unknown as jest.Mock)).not.toHaveBeenCalled();
    });
});
describe("CRUD de las entidades", () => {
    const entities = [
        ["/api/kartings", "/api/kartings/1", "EMPLEADO", "EMPLEADO", "ADMIN", kartingService, "create"],
        ["/api/personas", "/api/personas/1", "ADMIN", "ADMIN", "ADMIN", personaService, "create"],
        ["/api/localidades", "/api/localidades/1", "EMPLEADO", "EMPLEADO", "ADMIN", localidadService, "create"],
        ["/api/circuitos", "/api/circuitos/1", "ADMIN", "EMPLEADO", "ADMIN", circuitoService, "create"],
        ["/api/tiposLicencias", "/api/tiposLicencias/1", "EMPLEADO", "EMPLEADO", "ADMIN", tipoLicenciaService, "create"],
        ["/api/tiposKartings", "/api/tiposKartings/1", "EMPLEADO", "EMPLEADO", "ADMIN", tipoKartingService, "create"],
        ["/api/torneos", "/api/torneos/1", "EMPLEADO", "EMPLEADO", "ADMIN", torneoService, "create"],
        ["/api/licencias", "/api/licencias/1", "EMPLEADO", "EMPLEADO", "ADMIN", licenciaService, "create"],
        // Reservas queda fuera de esta tabla: su contrato ya no admite un body vacío
        // ni pasa el body crudo al service. Tiene su propio describe más abajo.
    ] as const;

    it.each(entities)(
        "crea un recurso en %s",
        async (path, _idPath, role, _updateRole, _deleteRole, service, createMethod) => {
            const response = await request(app)
                .post(path)
                .set("Authorization", `Bearer ${token(role)}`)
                .send(bodies[path]);

            expect(response.status).toBe(201);
            expect(
                (looseService(service)[createMethod] as unknown as jest.Mock)
            ).toHaveBeenCalled();
        }
    );

    it.each(entities)(
        "actualiza y elimina un recurso en %s",
        async (_path, idPath, _role, updateRole, deleteRole, service, _createMethod) => {
            const update = await request(app)
                .patch(idPath)
                .set("Authorization", `Bearer ${token(updateRole)}`)
                .send({ actualizado: true });

            expect(update.status).toBe(200);
            expect((service.update as unknown as jest.Mock))
                .toHaveBeenCalledWith(1, { actualizado: true });

            const deletion = await request(app)
                .delete(idPath)
                .set("Authorization", `Bearer ${token(deleteRole)}`);

            expect(deletion.status).toBe(200);

            if (service === personaService) {
                expect(looseMock(personaService.borrarPersona))
                    .toHaveBeenCalledWith(1);
            } else {
                expect("delete" in service).toBe(true);

                if ("delete" in service) {
                    expect(looseMock(service.delete))
                        .toHaveBeenCalledWith(1);
                }
            }
        }
    );
});


describe("reservas", () => {
    const bodyValido = {
        fechaReserva: "2026-12-01",
        horaInicio: "10:00",
        horaFin: "12:00",
        Personas_idPersona: 1,
        Circuitos_idCircuitos: 1,
        Kartings_idKartings: 4,
    };

    it("crea una reserva con una franja horaria valida", async () => {
        const response = await request(app)
            .post("/api/reservas")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send(bodyValido);

        expect(response.status).toBe(201);
        expect(reservaService.realizarReserva as unknown as jest.Mock).toHaveBeenCalled();
    });

    // El controller no valida ni filtra: eso vive en el service (reserva.service.test.ts)
    it("le pasa el body tal cual al service", async () => {
        const response = await request(app)
            .post("/api/reservas")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send({ ...bodyValido, monto: 1 });

        expect(response.status).toBe(201);
        expect(reservaService.realizarReserva as unknown as jest.Mock)
            .toHaveBeenCalledWith({ ...bodyValido, monto: 1 }, 1);
    });

    it("le pasa el patch tal cual al service", async () => {
        const response = await request(app)
            .patch("/api/reservas/1")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send({ monto: 1, actualizado: true });

        expect(response.status).toBe(200);
        // el 1 final es la restriccion de pertenencia: el token de prueba es CLIENTE
        expect(reservaService.update as unknown as jest.Mock)
            .toHaveBeenCalledWith(1, { monto: 1, actualizado: true }, 1);
    });

    it("elimina una reserva", async () => {
        const response = await request(app)
            .delete("/api/reservas/1")
            .set("Authorization", `Bearer ${token("EMPLEADO")}`);

        expect(response.status).toBe(200);
        // sin restriccion: un EMPLEADO opera sobre cualquier reserva
        expect(reservaService.delete as unknown as jest.Mock).toHaveBeenCalledWith(1, undefined);
    });

    it("limita a las propias las operaciones de un CLIENTE", async () => {
        // el token de prueba es de idPersona 1
        await request(app)
            .post("/api/reservas")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send(bodyValido);
        expect(reservaService.realizarReserva as unknown as jest.Mock)
            .toHaveBeenCalledWith(expect.anything(), 1);

        await request(app)
            .delete("/api/reservas/5")
            .set("Authorization", `Bearer ${token("CLIENTE")}`);
        expect(reservaService.delete as unknown as jest.Mock).toHaveBeenCalledWith(5, 1);
    });

    it("/mias devuelve las reservas del token y no matchea como /:id", async () => {
        looseMock(reservaService.getPorPersona).mockResolvedValue([{ idReservas: 7 }]);

        const response = await request(app)
            .get("/api/reservas/mias")
            .set("Authorization", `Bearer ${token("CLIENTE")}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([{ idReservas: 7 }]);
        expect(reservaService.getPorPersona as unknown as jest.Mock).toHaveBeenCalledWith(1);
        expect(reservaService.getById as unknown as jest.Mock).not.toHaveBeenCalled();
    });
});

describe("inscripciones", () => {
    // El controller no valida ni arma nada: eso vive en el service
    // (inscripcion.service.test.ts). Aca solo se chequea el ruteo y la pertenencia.
    it("le pasa el body tal cual al service y restringe a un CLIENTE", async () => {
        const response = await request(app)
            .post("/api/inscripciones")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send({ Torneos_idTorneos: 1, Personas_idPersona: 9 });

        expect(response.status).toBe(201);
        // el 1 final es la restriccion de pertenencia: el token de prueba es CLIENTE
        expect(inscripcionService.create as unknown as jest.Mock)
            .toHaveBeenCalledWith({ Torneos_idTorneos: 1, Personas_idPersona: 9 }, 1);
    });

    it("no restringe el alta de un EMPLEADO", async () => {
        await request(app)
            .post("/api/inscripciones")
            .set("Authorization", `Bearer ${token("EMPLEADO")}`)
            .send({ Torneos_idTorneos: 1, Personas_idPersona: 9 });

        expect(inscripcionService.create as unknown as jest.Mock)
            .toHaveBeenCalledWith(expect.anything(), undefined);
    });

    it("un CLIENTE puede pedir la baja, limitada a la propia", async () => {
        const response = await request(app)
            .delete("/api/inscripciones/1/1")
            .set("Authorization", `Bearer ${token("CLIENTE")}`);

        expect(response.status).toBe(200);
        expect(inscripcionService.delete as unknown as jest.Mock)
            .toHaveBeenCalledWith(1, 1, 1);
    });

    it("un ADMIN da de baja cualquier inscripcion", async () => {
        await request(app)
            .delete("/api/inscripciones/1/9")
            .set("Authorization", `Bearer ${token("ADMIN")}`);

        expect(inscripcionService.delete as unknown as jest.Mock)
            .toHaveBeenCalledWith(1, 9, undefined);
    });

    it("ya no expone PUT", async () => {
        const response = await request(app)
            .put("/api/inscripciones/1/1")
            .set("Authorization", `Bearer ${token("ADMIN")}`)
            .send({ actualizado: true });

        expect(response.status).toBe(404);
    });

    it("/mias devuelve las del token y no matchea como /:Torneos_idTorneos", async () => {
        looseMock(inscripcionService.getPorPersona).mockResolvedValue([{ Torneos_idTorneos: 7 }]);

        const response = await request(app)
            .get("/api/inscripciones/mias")
            .set("Authorization", `Bearer ${token("CLIENTE")}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([{ Torneos_idTorneos: 7 }]);
        expect(inscripcionService.getPorPersona as unknown as jest.Mock).toHaveBeenCalledWith(1);
        expect(inscripcionService.getById as unknown as jest.Mock).not.toHaveBeenCalled();
    });
});

describe("rutas con claves compuestas", () => {
    const compositeRoutes = [
        [
            "/api/carreras",
            "/api/carreras/2026-01-01/1/1",
            "EMPLEADO",
            carreraService,
            "put",
            "crearCarrera",
            "EMPLEADO",
        ],
        [
            "/api/participaciones",
            "/api/participaciones/2026-01-01/1/1/1",
            "EMPLEADO",
            participacionService,
            "put",
            "registrarParticipacion",
            "EMPLEADO",
        ],
        // inscripciones queda fuera de esta tabla: ya no tiene PUT. Tiene su propio describe.
    ] as const;

    it.each(compositeRoutes)("crea y actualiza recursos en %s", async (path, idPath, role, service, method, createMethod, updateRole) => {
        const create = await request(app)
            .post(path)
            .set("Authorization", `Bearer ${token(role)}`)
            .send(bodies[path]);

        expect(create.status).toBe(201);
        expect((looseService(service)[createMethod] as unknown as jest.Mock)).toHaveBeenCalled();

        const update = await request(app)
            [method](idPath)
            .set("Authorization", `Bearer ${token(updateRole)}`)
            .send({ actualizado: true });

        expect(update.status).toBe(200);
        expect((service.update as unknown as jest.Mock)).toHaveBeenCalled();
    });
});

describe("resultados de carrera", () => {
    it("rechaza con 400 una fecha de carrera con hora en la URL", async () => {
        const response = await request(app)
            .get("/api/participaciones/2026-11-09T03:00:00-03:00/1/1/1")
            .set("Authorization", `Bearer ${token("ADMIN")}`);

        expect(response.status).toBe(400);
    });

    it("un CLIENTE no puede cargarse resultados", async () => {
        const response = await request(app)
            .post("/api/participaciones")
            .set("Authorization", `Bearer ${token("CLIENTE")}`)
            .send({});

        expect(response.status).toBe(403);
        expect(participacionService.registrarParticipacion as unknown as jest.Mock).not.toHaveBeenCalled();
    });

    it("un EMPLEADO carga la clasificación completa de una carrera", async () => {
        const response = await request(app)
            .post("/api/participaciones/carrera")
            .set("Authorization", `Bearer ${token("EMPLEADO")}`)
            .send({
                Carrera_Torneos_idTorneos: 1, Carrera_Circuitos_idCircuitos: 1,
                Carrera_fecha: "2026-09-05",
                resultados: [{ Personas_idPersona: "3", posicion_final: "1", tiempo: "00:12:35", puntos: 99 }]
            });

        expect(response.status).toBe(201);
        const [claves, resultados] = (participacionService.registrarResultadosCarrera as unknown as jest.Mock).mock.calls[0] as any[];
        expect(claves.Carrera_Torneos_idTorneos).toBe(1);
        // los puntos del body no llegan al service
        expect(resultados).toEqual([{ Personas_idPersona: 3, posicion_final: 1, tiempo: "00:12:35" }]);
    });

    it("un CLIENTE ve la clasificación de una carrera", async () => {
        looseMock(participacionService.getClasificacionCarrera).mockResolvedValue([{ posicion: 1 }]);

        const response = await request(app)
            .get("/api/participaciones/carrera/2026-09-05/2/3")
            .set("Authorization", `Bearer ${token("CLIENTE")}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([{ posicion: 1 }]);
        const [claves] = (participacionService.getClasificacionCarrera as unknown as jest.Mock).mock.calls[0] as any[];
        expect(claves).toMatchObject({ Carrera_Torneos_idTorneos: 2, Carrera_Circuitos_idCircuitos: 3 });
        expect(participacionService.getById as unknown as jest.Mock).not.toHaveBeenCalled();
    });

    it("pasa el filtro de estado al listado de torneos", async () => {
        const response = await request(app)
            .get("/api/torneos?estado=proximo")
            .set("Authorization", `Bearer ${token("CLIENTE")}`);

        expect(response.status).toBe(200);
        expect(torneoService.getAll as unknown as jest.Mock).toHaveBeenCalledWith("proximo", undefined);
    });

    it("rechaza una carga sin lista de resultados", async () => {
        const response = await request(app)
            .post("/api/participaciones/carrera")
            .set("Authorization", `Bearer ${token("EMPLEADO")}`)
            .send({ resultados: "nada" });

        expect(response.status).toBe(400);
        expect(participacionService.registrarResultadosCarrera as unknown as jest.Mock).not.toHaveBeenCalled();
    });
});

describe("autenticación", () => {
    it("registra una persona", async () => {
        looseMock(authService.register).mockResolvedValue({ idPersona: 1 });

        const response = await request(app)
            .post("/api/auth/register")
            .send(persona);

        expect(response.status).toBe(201);
        expect(response.body).toEqual({ idPersona: 1 });
        expect((authService.register as unknown as jest.Mock)).toHaveBeenCalledWith(persona);
    });

    it("inicia sesión y devuelve el token", async () => {
        looseMock(authService.login).mockResolvedValue({
            token: "token-de-prueba",
            persona: { idPersona: 1 },
        });

        const response = await request(app)
            .post("/api/auth/login")
            .send({ mail: "test@test.com", contraseña: "secret" });

        expect(response.status).toBe(200);
        expect(response.body.token).toBe("token-de-prueba");
    });
});

describe("campos obligatorios", () => {
    it("un POST sin body corta con 400 y no llega al service", async () => {
        const response = await request(app)
            .post("/api/kartings")
            .set("Authorization", `Bearer ${token("EMPLEADO")}`);

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("Faltan campos obligatorios: categoria, modelo, estado, fechaAdquisicion, TiposKarting_idTiposKarting");
        expect(kartingService.create as unknown as jest.Mock).not.toHaveBeenCalled();
    });

    it("lista solo los campos que faltan", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .send({ mail: "test@test.com", contraseña: "" });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("Faltan campos obligatorios: contraseña");
        expect(authService.login as unknown as jest.Mock).not.toHaveBeenCalled();
    });
});

describe("body mal formado", () => {
    it("un JSON roto responde 400 y no 500", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .set("Content-Type", "application/json")
            .send('{"mail": "a@a.com",');

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("El cuerpo de la request no es un JSON válido");
    });
});

describe("documentación OpenAPI", () => {
    it("manda el token a las rutas protegidas y deja públicas las de auth", async () => {
        const { body: spec } = await request(app).get("/api-docs.json");

        expect(spec.security).toEqual([{ bearerAuth: [] }]);
        expect(spec.paths["/api/auth/login"].post.security).toEqual([]);
        expect(spec.paths["/api/auth/localidades"].get.security).toEqual([]);
        for (const path of ["/api/personas/{id}/rol", "/api/personas/empleado", "/api/reservas/fechas", "/api/licencias/mias"]) {
            expect(spec.paths[path]).toBeDefined();
        }
    });
});

describe("borrado solo ADMIN", () => {
    it.each([
        ["/api/kartings/1", kartingService],
        ["/api/localidades/1", localidadService],
    ] as const)("un EMPLEADO no puede borrar %s", async (path, service) => {
        const response = await request(app)
            .delete(path)
            .set("Authorization", `Bearer ${token("EMPLEADO")}`);

        expect(response.status).toBe(403);
        expect(service.delete as unknown as jest.Mock).not.toHaveBeenCalled();
    });
});

describe("números como string en el body", () => {
    it("un circuito con maximo \"3\" llega al service como número", async () => {
        await request(app)
            .post("/api/circuitos")
            .set("Authorization", `Bearer ${token("ADMIN")}`)
            .send({ distancia: "800", dificultad: "media", maximo: "3" });

        expect(circuitoService.create as unknown as jest.Mock)
            .toHaveBeenCalledWith({ distancia: 800, dificultad: "media", maximo: 3 });
    });
});

describe("rate limit del login", () => {
    // el limiter se saltea con NODE_ENV=test: aca lo activamos solo para este describe
    beforeEach(() => { process.env.NODE_ENV = "development"; });
    afterEach(() => { process.env.NODE_ENV = "test"; });

    // X-Forwarded-For simula la IP real del cliente que Railway pone delante del proxy
    const login = (ip: string) => request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", ip)
        .send({ mail: "a@a.com", "contraseña": "x" });

    it("cuenta por IP real detrás del proxy y solo los intentos fallidos", async () => {
        looseMock(authService.login).mockResolvedValue({ token: "t" });
        for (let i = 0; i < 12; i++) {
            expect((await login("10.0.0.1")).status).toBe(200);
        }

        (authService.login as any).mockRejectedValue(new AppError("Credenciales invalidas", 401));
        for (let i = 0; i < 10; i++) {
            expect((await login("10.0.0.2")).status).toBe(401);
        }
        const bloqueado = await login("10.0.0.2");
        expect(bloqueado.status).toBe(429);
        expect(bloqueado.body.message).toMatch(/Demasiados intentos/);

        // otra IP no comparte el cupo
        expect((await login("10.0.0.3")).status).toBe(401);
    });
});

