# Orientações do projeto

Este projeto é um redirecionamento estático da Netlify, sem framework ou código de servidor. `netlify.toml` define `public/` como diretório de publicação, e `public/_redirects` contém a regra de redirecionamento.

Mantenha a regra em um único lugar. O status 302 permite trocar o destino sem marcar o redirecionamento como permanente; `:splat` preserva o caminho original.
