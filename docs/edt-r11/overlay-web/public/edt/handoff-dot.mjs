// Deliberadamente sin ID, URL, credenciales, datos libres, envío ni permiso.
const activities=new Map([
 ['Negocio','negocio'],['Crear web','sitio web'],['Contenido','contenido'],
 ['Organización','organización'],['Otro','general']
]);
const intents=new Map([
 ['alcance','Ayúdame a definir el alcance. Hazme una pregunta para empezar.'],
 ['pasos','Ayúdame a proponer tres primeros pasos y un criterio de éxito.']
]);
export function prepararMensajeDot(activity,intent){
 const idea=activities.get(activity), task=intents.get(intent);
 if(!idea||!task)return null;
 return 'Dot, quiero organizar un proyecto de '+idea+'. '+task+
   ' No solicites acceso ni ejecutes acciones; primero aclaremos qué quiero lograr.';
}
