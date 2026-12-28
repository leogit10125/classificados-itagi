import { api } from "./client";

export const PerfilAPI = {
    dados() {
        return api("/perfil");
    },

    atualizar(dados) {
        return api("/perfil", {
            method: "PATCH",
            body: JSON.stringify(dados)
        });
    }
};
